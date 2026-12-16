'use client';

import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  X,
  QrCode,
  CheckCircle2,
  ShieldCheck,
  Timer,
  ExternalLink,
} from 'lucide-react';
import {
  useBrewSpace,
  type BrewOrderView,
} from '@/context/BrewSpaceProvider';

interface QRISPaymentModalProps {
  order: BrewOrderView;
  accessToken: string | null;
  onSuccess: (order: BrewOrderView) => void;
  onClose: () => void;
}

export const QRISPaymentModal: React.FC<QRISPaymentModalProps> = ({
  order,
  accessToken,
  onSuccess,
  onClose,
}) => {
  const { simulateOrderPayment, refreshSingleOrder, showToast } =
    useBrewSpace();
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    if (order.raw.expiresAt) {
      return Math.max(
        0,
        Math.floor((new Date(order.raw.expiresAt).getTime() - Date.now()) / 1000),
      );
    }
    return 300;
  });
  const [isProcessing, setIsProcessing] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const qrPayload =
    order.qrString ||
    order.paymentUrl ||
    `PATAWI-QRIS:${order.orderNumber}:${order.total}`;

  useEffect(() => {
    QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 1,
      color: { dark: '#26160F', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(null));
  }, [qrPayload]);

  // Countdown synced to expiresAt if present.
  useEffect(() => {
    const timer = setInterval(() => {
      if (order.raw.expiresAt) {
        const diff = Math.max(
          0,
          Math.floor(
            (new Date(order.raw.expiresAt).getTime() - Date.now()) / 1000,
          ),
        );
        setSecondsLeft(diff);
      } else {
        setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [order.raw.expiresAt]);

  // Poll backend for real webhook settlement.
  useEffect(() => {
    const interval = setInterval(async () => {
      const latest = await refreshSingleOrder(order.id, accessToken);
      if (latest && latest.isPaymentVerified) {
        showToast('Pembayaran QRIS terverifikasi otomatis!');
        onSuccess(latest);
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [order.id, accessToken, refreshSingleOrder, onSuccess, showToast]);

  const formatTimer = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleSimulatePayment = async () => {
    setIsProcessing(true);
    try {
      const paid = await simulateOrderPayment(order.id, accessToken);
      if (paid) {
        showToast('Pembayaran QRIS Terverifikasi Otomatis!');
        onSuccess(paid);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-in fade-in select-none">
      <div className="bg-white rounded-3xl max-w-[420px] w-full p-6 shadow-2xl border border-[#ECE4DA] relative animate-in zoom-in-95 depth-card rim-light font-sans">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-[#EFE8E0] text-[#75645C] hover:text-[#26160F] hover:bg-[#E5DCD2] transition-colors cursor-pointer"
          aria-label="Tutup Pembayaran QRIS"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center pt-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#865225] bg-[#FDF3EB] px-3 py-1 rounded-full uppercase tracking-wider mb-2 border border-[#FDB882]/40">
            <QrCode className="w-3.5 h-3.5 text-[#C86826]" />
            QRIS Dinamis • All E-Wallet &amp; Bank
          </span>
          <h3 className="font-serif text-[20px] font-bold text-[#26160F]">
            Pindai untuk Membayar
          </h3>
          <p className="text-[11px] font-mono text-[#75645C] mt-0.5">
            Order #{order.orderNumber}
          </p>
        </div>

        <div className="my-5 p-4 bg-[#FAF7F2] rounded-2xl border border-[#ECE4DA] flex flex-col items-center">
          <div className="w-52 h-52 bg-white rounded-xl p-3 shadow-inner border border-[#ECE4DA] flex items-center justify-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QRIS ${order.orderNumber}`}
                className="w-full h-full object-contain"
              />
            ) : (
              <QrCode className="w-24 h-24 text-[#26160F]" />
            )}
          </div>

          <div className="mt-3 text-center">
            <span className="text-[10.5px] font-bold text-[#75645C] uppercase tracking-wider block">
              Total Tagihan
            </span>
            <span className="font-serif text-[22px] font-bold text-[#26160F]">
              Rp {order.total.toLocaleString('id-ID')}
            </span>
          </div>

          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#865225] bg-white px-3 py-1 rounded-full border border-[#ECE4DA]">
            <Timer className="w-3.5 h-3.5 text-[#C86826]" />
            <span>Selesaikan dalam {formatTimer(secondsLeft)}</span>
          </div>
        </div>

        <div className="space-y-2">
          {order.canSimulate && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleSimulatePayment}
              className="w-full min-h-[46px] flex items-center justify-center gap-2 bg-[#26160F] hover:bg-[#C86826] disabled:opacity-60 text-white py-3 rounded-2xl font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95"
            >
              <CheckCircle2 className="w-4 h-4 text-[#FDB882]" />
              {isProcessing
                ? 'Memverifikasi Pembayaran...'
                : 'Simulasikan Pembayaran Berhasil (Staging)'}
            </button>
          )}

          {order.paymentUrl && !order.canSimulate && (
            <a
              href={order.paymentUrl}
              target="_blank"
              rel="noreferrer"
              className="w-full min-h-[46px] flex items-center justify-center gap-2 bg-[#26160F] hover:bg-[#C86826] text-white py-3 rounded-2xl font-bold text-xs shadow-sm transition-all"
            >
              <ExternalLink className="w-4 h-4 text-[#FDB882]" />
              Buka Halaman Pembayaran Midtrans
            </a>
          )}

          <div className="flex items-center justify-center gap-1.5 text-[10.5px] text-[#75645C] pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Terverifikasi otomatis oleh sistem Patawi BrewSpace</span>
          </div>
        </div>
      </div>
    </div>
  );
};
