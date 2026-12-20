'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Download, CheckCircle2, Mail } from 'lucide-react';
import {
  useBrewSpace,
  type BrewOrderView,
} from '@/context/BrewSpaceProvider';

interface InvoiceModalProps {
  order: BrewOrderView;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  order,
  onClose,
}) => {
  const { resendInvoiceEmail } = useBrewSpace();
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);

  useEffect(() => {
    QRCode.toDataURL(`PATAWI-INV:${order.orderNumber}:${order.total}`, {
      width: 120,
      margin: 1,
      color: { dark: '#26160F', light: '#FFFFFF' },
    })
      .then(setQrUrl)
      .catch(() => setQrUrl(null));
  }, [order.orderNumber, order.total]);

  const handleDownload = () => {
    window.print();
  };

  const handleResendEmail = async () => {
    setSendingEmail(true);
    setEmailNotice(null);
    try {
      const result = await resendInvoiceEmail(
        order.id,
        order.customerInfo.email || undefined,
        order.accessToken,
      );
      if (!result.sent) {
        setEmailNotice(
          `${result.message} Anda dapat menggunakan tombol Cetak / Unduh PDF di bawah.`,
        );
      }
    } finally {
      setSendingEmail(false);
    }
  };

  const courierLabel =
    order.courierService === 'pickup'
      ? 'Pick Up di Roastery Purwokerto Utara'
      : order.courierService === 'jne_reg'
        ? 'JNE Regular Service (2-3 Hari)'
        : order.courierService === 'jne_yes'
          ? 'JNE YES Next Day Service'
          : 'GoSend Instant Delivery (Purwokerto)';

  const storeNpwp = (process.env.NEXT_PUBLIC_STORE_NPWP || '').trim();
  const ppnAmount = order.ppnAmount > 0 ? order.ppnAmount : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in select-none"
      onClick={onClose}
    >
      <div
        className="bg-[#FAF7F2] rounded-[28px] max-w-[480px] w-full p-4 depth-card rim-light border border-[#ECE4DA] shadow-[0_8px_32px_rgba(22,12,7,0.18)] max-h-[92vh] overflow-y-auto no-scrollbar relative animate-in zoom-in-95"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3.5 border-b border-[#ECE4DA]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#865225]">
              Faktur Pembelian Resmi
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] w-10 h-10 rounded-full bg-white hover:bg-[#EFE8E0] border border-[#ECE4DA] text-[#75645C] hover:text-[#26160F] flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Tutup Faktur"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-[#26160F]">
          <div className="flex items-start justify-between">
            <div>
              <span className="font-serif text-[22px] font-bold text-[#26160F] tracking-tight leading-none block">
                Patawi Coffee
              </span>
              <span className="text-[11px] text-[#865225] font-semibold block mt-0.5">
                Specialty Coffee Roastery &amp; Lab
              </span>
              <p className="text-[10px] text-[#75645C] mt-1 leading-tight max-w-[230px]">
                Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab. Banyumas, Jawa Tengah 53171
                <br />
                WA: +62 813 2755 9999
                {storeNpwp && (
                  <>
                    <br />
                    NPWP: {storeNpwp}
                  </>
                )}
              </p>
            </div>

            <div className="text-right">
              <span className="font-mono font-bold text-xs bg-white px-2 py-0.5 rounded border border-[#ECE4DA] inline-block">
                #{order.orderNumber}
              </span>
              <span className="text-[10px] text-[#75645C] block mt-1">
                {order.date}
              </span>
              <span className="inline-flex items-center gap-1 mt-1 text-[9.5px] font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                <CheckCircle2 className="w-2.5 h-2.5" />
                {order.isPaymentVerified ? 'LUNAS (QRIS)' : 'MENUNGGU BAYAR'}
              </span>
            </div>
          </div>

          <div className="bg-white p-3.5 rounded-[12px] border border-[#ECE4DA] depth-card grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-[9.5px] text-[#75645C] uppercase font-bold tracking-wider block">
                Penerima / Pemesan:
              </span>
              <strong className="text-xs text-[#26160F] block truncate mt-0.5">
                {order.customerInfo.name}
              </strong>
              <span className="text-[10.5px] text-[#75645C] font-mono block truncate">
                {order.customerInfo.email || order.customerInfo.phone}
              </span>
              <span className="text-[10px] font-bold text-[#865225] block mt-0.5">
                {order.customerInfo.isGuest
                  ? 'Pelanggan Tamu (Guest)'
                  : 'Member Terdaftar Patawi'}
              </span>
            </div>

            <div>
              <span className="text-[9.5px] text-[#75645C] uppercase font-bold tracking-wider block">
                Metode Pengiriman:
              </span>
              <strong className="text-xs text-[#26160F] block truncate mt-0.5">
                {courierLabel}
              </strong>
              <span className="text-[10.5px] text-[#75645C] block truncate leading-tight mt-0.5">
                {order.address || 'Patawi Coffee Roastery Purwokerto Utara (Self Pick-up)'}
              </span>
              {order.trackingCode && (
                <span className="text-[10px] font-mono text-[#C86826] font-bold block mt-0.5">
                  Resi: {order.trackingCode}
                </span>
              )}
            </div>
          </div>

          <div className="bg-white rounded-[12px] border border-[#ECE4DA] p-3.5 space-y-2 text-xs">
            <div className="flex justify-between font-bold text-[10px] text-[#75645C] uppercase pb-1.5 border-b border-[#F4EFE9]">
              <span>Item Biji Kopi</span>
              <span>Subtotal</span>
            </div>
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex justify-between items-start gap-2 py-1 border-b border-[#FAF7F2] last:border-b-0"
              >
                <div className="min-w-0">
                  <strong className="text-[#26160F] block truncate">
                    {item.name}
                  </strong>
                  <span className="text-[10.5px] text-[#75645C]">
                    {item.quantity}x ({item.weightLabel} • {item.grindLabel})
                  </span>
                </div>
                <span className="font-mono font-semibold text-[#26160F] shrink-0">
                  Rp {(item.price * item.quantity).toLocaleString('id-ID')}
                </span>
              </div>
            ))}

            <div className="pt-2 border-t border-[#ECE4DA] space-y-1 text-[11px]">
              <div className="flex justify-between text-[#5C4D46]">
                <span>Subtotal Produk</span>
                <span>Rp {order.subtotal.toLocaleString('id-ID')}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-[#C86826]">
                  <span>Diskon ({order.voucherCode || 'Promo'})</span>
                  <span>- Rp {order.discount.toLocaleString('id-ID')}</span>
                </div>
              )}
              <div className="flex justify-between text-[#5C4D46]">
                <span>Ongkos Kirim</span>
                <span>Rp {order.shippingFee.toLocaleString('id-ID')}</span>
              </div>
              {ppnAmount > 0 && (
                <div className="flex justify-between text-[#75645C]">
                  <span>Termasuk PPN (11%)</span>
                  <span>Rp {ppnAmount.toLocaleString('id-ID')}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm text-[#26160F] pt-1.5 border-t border-[#F4EFE9]">
                <span>Total Akhir</span>
                <span className="font-serif text-[#C86826]">
                  Rp {order.total.toLocaleString('id-ID')}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 bg-white p-3 rounded-[12px] border border-[#ECE4DA]">
            <div>
              <span className="text-[10px] font-bold text-[#865225] uppercase block">
                Validasi Faktur Digital
              </span>
              <p className="text-[10.5px] text-[#75645C] mt-0.5">
                Dokumen sah diterbitkan oleh Patawi BrewSpace Commercial System.
              </p>
            </div>
            {qrUrl && (
              <img
                src={qrUrl}
                alt="QR Invoice"
                className="w-16 h-16 rounded-lg border border-[#ECE4DA] shrink-0"
              />
            )}
          </div>
        </div>

        {emailNotice && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800 print:hidden">
            {emailNotice}
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5 print:hidden">
            <button
            type="button"
            disabled={sendingEmail}
            onClick={handleResendEmail}
            className="min-h-[44px] flex items-center justify-center gap-1.5 bg-white hover:bg-[#EFE8E0] text-[#26160F] border border-[#ECE4DA] rounded-full text-xs font-bold cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5 text-[#C86826]" />
            {sendingEmail ? 'Mengirim...' : 'Kirim Ulang Email'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="min-h-[44px] flex items-center justify-center gap-1.5 bg-[#26160F] hover:bg-[#C86826] text-white rounded-full text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#FDB882]" />
            Cetak / Unduh PDF
          </button>
        </div>
      </div>
    </div>
  );
};
