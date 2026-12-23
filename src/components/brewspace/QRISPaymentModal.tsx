'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  X,
  QrCode,
  CheckCircle,
  ShieldCheck,
  Timer,
  ArrowSquareOut,
  DownloadSimple,
} from '@phosphor-icons/react';
import {
  useBrewSpace,
  type BrewOrderView,
} from '@/context/BrewSpaceProvider';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';

interface QRISPaymentModalProps {
  order: BrewOrderView;
  accessToken: string | null;
  onSuccess: (order: BrewOrderView) => void;
  onClose: () => void;
}

function isSafeExternalPaymentHref(url: string | null | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('/')) return false;
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== 'https:' &&
      !(
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
      )
    ) {
      return false;
    }
    // Hide links pointing back to the app's own internal /orders/... page so users stay inside BrewSpace SPA.
    if (
      typeof window !== 'undefined' &&
      parsed.origin === window.location.origin &&
      parsed.pathname.startsWith('/orders/')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export const QRISPaymentModal: React.FC<QRISPaymentModalProps> = ({
  order,
  accessToken,
  onSuccess,
  onClose,
}) => {
  const { simulateOrderPayment, refreshSingleOrder, showToast } =
    useBrewSpace();
  const parseExpiresSeconds = (expiresAt?: string | null): number => {
    if (!expiresAt) return 300;
    const ms = new Date(expiresAt).getTime();
    if (!Number.isFinite(ms)) return 300;
    return Math.max(0, Math.floor((ms - Date.now()) / 1000));
  };

  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    parseExpiresSeconds(order.raw.expiresAt),
  );
  const [forceExpired, setForceExpired] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [qrState, setQrState] = useState<{ payload: string; dataUrl: string } | null>(null);
  const mountedRef = useRef(true);
  const isExpired = forceExpired || secondsLeft <= 0;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const dialogRef = useRef<HTMLDivElement>(null);
  const captureOpener = useDialogFocusRestore(true);

  useDialogKeyTrap({
    dialogRef,
    onCaptureOpener: captureOpener,
    onClose,
  });

  // Only encode genuine QRIS strings (never Snap/Xendit redirect URLs) as scannable QRIS images.
  const qrPayload = order.qrString?.trim() || '';
  const hasRealQrPayload = Boolean(qrPayload);
  const qrDataUrl =
    hasRealQrPayload && qrState?.payload === qrPayload
      ? qrState.dataUrl
      : null;

  useEffect(() => {
    if (!hasRealQrPayload || !qrPayload) {
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#26160F', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrState({ payload: qrPayload, dataUrl: url });
      })
      .catch(() => {
        if (!cancelled) setQrState(null);
      });
    return () => {
      cancelled = true;
    };
  }, [hasRealQrPayload, qrPayload]);

  useEffect(() => {
    if (isExpired) return;
    const rawExpiresAt = order.raw.expiresAt;
    const hasValidExpiresAt = Boolean(
      rawExpiresAt && Number.isFinite(new Date(rawExpiresAt).getTime()),
    );
    const timer = setInterval(() => {
      if (hasValidExpiresAt && rawExpiresAt) {
        setSecondsLeft(parseExpiresSeconds(rawExpiresAt));
      } else {
        setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [order.raw.expiresAt, isExpired]);

  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);
  const settledRef = useRef(false);

  useEffect(() => {
    if (isExpired) return;
    const interval = setInterval(async () => {
      if (settledRef.current) return;
      const latest = await refreshSingleOrder(order.id, accessToken);
      if (!latest || settledRef.current) return;
      if (latest.isPaymentVerified) {
        settledRef.current = true;
        showToast('Pembayaran terverifikasi otomatis.');
        onSuccessRef.current(latest);
      } else if (
        latest.dbStatus === 'Kedaluwarsa' ||
        latest.dbStatus === 'Dibatalkan'
      ) {
        setForceExpired(true);
        setSecondsLeft(0);
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [order.id, accessToken, refreshSingleOrder, showToast, isExpired]);

  const formatTimer = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleDownloadQr = async () => {
    if (!qrDataUrl || isDownloading) return;
    setIsDownloading(true);
    try {
      const safeOrder = order.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '');
      const filename = `qris-patawi-${safeOrder || 'order'}.png`;

      const hiResQrUrl = await QRCode.toDataURL(qrPayload, {
        width: 720,
        margin: 4,
        color: { dark: '#26160F', light: '#FFFFFF' },
      });

      let downloadUrl = hiResQrUrl;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const width = 840;
        const height = 1040;
        canvas.width = width;
        canvas.height = height;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);

        ctx.fillStyle = '#26160F';
        ctx.textAlign = 'center';
        ctx.font = 'bold 34px Georgia, serif';
        ctx.fillText('Patawi Coffee Roastery', width / 2, 74);

        ctx.fillStyle = '#6B5A4C';
        ctx.font = '600 22px system-ui, -apple-system, sans-serif';
        ctx.fillText(`QRIS · Order #${order.orderNumber}`, width / 2, 114);

        const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('QR image load failed'));
          img.src = hiResQrUrl;
        });

        ctx.drawImage(qrImg, (width - 720) / 2, 150, 720, 720);

        ctx.fillStyle = '#6B5A4C';
        ctx.font = '600 20px system-ui, -apple-system, sans-serif';
        ctx.fillText('TOTAL TAGIHAN', width / 2, 928);

        ctx.fillStyle = '#26160F';
        ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
        ctx.fillText(`Rp ${order.total.toLocaleString('id-ID')}`, width / 2, 982);

        downloadUrl = canvas.toDataURL('image/png');
      }

      if (!mountedRef.current) return;
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast('QRIS berhasil diunduh.');
    } catch {
      if (mountedRef.current) {
        showToast('Gagal mengunduh gambar QRIS.');
      }
    } finally {
      if (mountedRef.current) {
        setIsDownloading(false);
      }
    }
  };

  const handleSimulatePayment = async () => {
    if (isExpired || settledRef.current) return;
    setIsProcessing(true);
    try {
      const paid = await simulateOrderPayment(order.id, accessToken);
      if (paid && !settledRef.current) {
        settledRef.current = true;
        showToast('Pembayaran terverifikasi.');
        onSuccessRef.current(paid);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] h-[100dvh] w-screen flex items-center justify-center p-4 bg-[#160C07]/70 backdrop-blur-[2px] overscroll-contain ptw-backdrop-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ptw-qris-modal-title"
        className="bg-white rounded-[28px] max-w-[420px] w-full max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-6 ptw-surface-modal relative font-sans ptw-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full ptw-btn-surface"
          aria-label="Tutup pembayaran QRIS"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="text-center pt-1 pr-10 pl-10">
          <h2
            id="ptw-qris-modal-title"
            className="font-serif text-xl font-bold text-[var(--color-text-primary)]"
          >
            Pindai untuk Membayar
          </h2>
          <p className="text-xs font-mono text-[var(--color-text-muted)] mt-1 tabular-nums">
            Order #{order.orderNumber}
          </p>
        </div>

        <div className="my-5 p-4 bg-[var(--color-bg-soft)] rounded-[16px] border border-[var(--color-border)] flex flex-col items-center">
          <div className="w-52 h-52 bg-white rounded-[12px] p-3 border border-[var(--color-border)] flex items-center justify-center relative overflow-hidden">
            {isExpired ? (
              <div className="text-center px-3 space-y-1.5">
                <p className="text-sm font-bold text-[var(--color-danger)]">
                  QRIS Kedaluwarsa
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Batas waktu pembayaran habis. Silakan buat pesanan baru.
                </p>
              </div>
            ) : !hasRealQrPayload ? (
              <div className="text-center px-3 space-y-1.5" role="alert">
                <p className="text-sm font-bold text-[var(--color-warning)]">
                  QRIS Belum Tersedia
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Gateway pembayaran belum mengembalikan kode QR. Muat ulang
                  status pesanan atau hubungi admin via WhatsApp.
                </p>
              </div>
            ) : qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Kode QRIS untuk pesanan ${order.orderNumber}`}
                width={208}
                height={208}
                className="w-full h-full object-contain"
              />
            ) : (
              <QrCode className="w-20 h-20 text-[var(--color-text-primary)]" aria-hidden="true" />
            )}
          </div>

          <button
            type="button"
            disabled={isExpired || !qrDataUrl || isDownloading}
            onClick={handleDownloadQr}
            className="mt-3 min-h-[44px] px-4 rounded-full ptw-btn-surface text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <DownloadSimple className="w-4 h-4" aria-hidden="true" />
            <span>{isDownloading ? 'Menyiapkan PNG...' : 'Unduh QRIS'}</span>
          </button>

          <div className="mt-3 text-center">
            <span className="text-xs font-semibold text-[var(--color-text-muted)] block">
              Total Tagihan
            </span>
            <span className="text-2xl font-bold text-[var(--color-text-primary)] tabular-nums">
              Rp {order.total.toLocaleString('id-ID')}
            </span>
          </div>

          <div
            className={`mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border tabular-nums ${
              isExpired
                ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)] border-[var(--color-danger)]/35'
                : 'text-[var(--color-text-accent)] bg-white border-[var(--color-border)]'
            }`}
          >
            <Timer className="w-4 h-4" aria-hidden="true" />
            <span>
              {isExpired
                ? 'Pembayaran kedaluwarsa'
                : `Selesaikan dalam ${formatTimer(secondsLeft)}`}
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          {order.canSimulate && !isExpired && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleSimulatePayment}
              className="w-full min-h-[48px] ptw-btn-espresso rounded-full font-semibold text-xs inline-flex items-center justify-center gap-2"
            >
              <CheckCircle className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
              <span>
                {isProcessing
                  ? 'Memverifikasi Pembayaran...'
                  : 'Simulasikan Pembayaran Berhasil (Staging)'}
              </span>
            </button>
          )}

          {isSafeExternalPaymentHref(order.paymentUrl) && !order.canSimulate && !isExpired && (
            <a
              href={order.paymentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[48px] ptw-btn-espresso rounded-full font-semibold text-xs inline-flex items-center justify-center gap-2"
            >
              <ArrowSquareOut className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
              <span>Buka Halaman Pembayaran</span>
            </a>
          )}

          <p className="flex items-center justify-center gap-1.5 text-xs text-[var(--color-text-muted)] pt-1">
            <ShieldCheck className="w-4 h-4 text-[var(--color-success)] shrink-0" aria-hidden="true" />
            <span>Terverifikasi otomatis setelah pembayaran selesai</span>
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
};
