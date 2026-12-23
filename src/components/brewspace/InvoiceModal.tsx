'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  X,
  DownloadSimple,
  CheckCircle,
  Clock,
  XCircle,
  Envelope,
} from '@phosphor-icons/react';
import {
  useBrewSpace,
  type BrewOrderView,
} from '@/context/BrewSpaceProvider';
import { STORE_ADDRESS, STORE_WHATSAPP_DISPLAY } from '@/lib/config/brand';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';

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

  const dialogRef = useRef<HTMLDivElement>(null);
  const captureOpener = useDialogFocusRestore(true);

  useDialogKeyTrap({
    dialogRef,
    onCaptureOpener: captureOpener,
    onClose,
  });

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
        ? 'JNE Regular (2–3 Hari)'
        : order.courierService === 'jne_yes'
          ? 'JNE YES (Next Day)'
          : 'Kurir In-House (Purwokerto)';

  const storeNpwp = (process.env.NEXT_PUBLIC_STORE_NPWP || '').trim();
  const ppnAmount = order.ppnAmount > 0 ? order.ppnAmount : 0;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="ptw-print-invoice-root fixed inset-0 z-[100] h-[100dvh] w-screen flex items-center justify-center p-3 sm:p-4 bg-[#160C07]/70 backdrop-blur-[2px] overscroll-contain ptw-backdrop-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ptw-invoice-modal-title"
        className="ptw-print-invoice-card bg-[var(--color-bg-soft)] rounded-[28px] max-w-[520px] w-full p-5 ptw-surface-modal max-h-[92dvh] overflow-y-auto overscroll-contain touch-auto relative font-sans ptw-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3.5 border-b border-[var(--color-border)]">
          <h2
            id="ptw-invoice-modal-title"
            className="text-xs font-bold tracking-wide uppercase text-[var(--color-text-accent)]"
          >
            Faktur Pembelian Resmi
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full ptw-btn-surface flex items-center justify-center print:hidden"
            aria-label="Tutup faktur"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-[var(--color-text-primary)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-serif text-xl font-bold leading-none block">
                Patawi Coffee Roastery
              </span>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1.5 leading-relaxed max-w-[260px]">
                {STORE_ADDRESS}
                <br />
                WA: {STORE_WHATSAPP_DISPLAY}
                {storeNpwp && (
                  <>
                    <br />
                    NPWP: {storeNpwp}
                  </>
                )}
              </p>
            </div>

            <div className="text-left sm:text-right space-y-1">
              <span className="font-mono font-bold text-xs bg-white px-2.5 py-1 rounded-md border border-[var(--color-border)] inline-block tabular-nums">
                #{order.orderNumber}
              </span>
              <span className="text-xs text-[var(--color-text-muted)] block tabular-nums">
                {order.date}
              </span>
              {(() => {
                const pStatus = order.raw.paymentStatus;
                const dStatus = order.dbStatus;
                if (order.isPaymentVerified) {
                  return (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--color-success-bg)] text-[var(--color-success)]">
                      <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      LUNAS
                    </span>
                  );
                }
                if (pStatus === 'refunded') {
                  return (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--color-bg-oat)] text-[var(--color-text-secondary)]">
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      REFUND
                    </span>
                  );
                }
                if (dStatus === 'Dibatalkan') {
                  return (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      DIBATALKAN
                    </span>
                  );
                }
                if (dStatus === 'Kedaluwarsa' || pStatus === 'expired') {
                  return (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      KEDALUWARSA
                    </span>
                  );
                }
                if (pStatus === 'failed') {
                  return (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      GAGAL
                    </span>
                  );
                }
                return (
                  <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--color-warning-bg)] text-[var(--color-warning)]">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    MENUNGGU BAYAR
                  </span>
                );
              })()}
            </div>
          </div>

          <div className="bg-white p-4 rounded-[12px] border border-[var(--color-border)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-xs text-[var(--color-text-muted)] font-semibold block">
                Penerima
              </span>
              <strong className="text-sm text-[var(--color-text-primary)] block mt-0.5">
                {order.customerInfo.name}
              </strong>
              <span className="text-xs text-[var(--color-text-secondary)] block break-all">
                {order.customerInfo.email || order.customerInfo.phone}
              </span>
              <span className="text-xs font-semibold text-[var(--color-text-accent)] block mt-0.5">
                {order.customerInfo.isGuest
                  ? 'Pelanggan Tamu'
                  : 'Member Terdaftar'}
              </span>
            </div>

            <div>
              <span className="text-xs text-[var(--color-text-muted)] font-semibold block">
                Pengiriman
              </span>
              <strong className="text-sm text-[var(--color-text-primary)] block mt-0.5">
                {courierLabel}
              </strong>
              <span className="text-xs text-[var(--color-text-secondary)] block leading-snug mt-0.5">
                {order.address || 'Patawi Coffee Roastery Purwokerto Utara (Pick Up)'}
              </span>
              {order.trackingCode && (
                <span className="text-xs font-mono text-[var(--color-text-accent)] font-bold block mt-0.5">
                  Resi: {order.trackingCode}
                </span>
              )}
            </div>
          </div>

          <div className="bg-white rounded-[12px] border border-[var(--color-border)] p-4 space-y-2 text-xs">
            <div className="flex justify-between font-semibold text-xs text-[var(--color-text-muted)] pb-2 border-b border-[var(--color-border)]">
              <span>Item Biji Kopi</span>
              <span>Subtotal</span>
            </div>
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex justify-between items-start gap-2 py-1.5 border-b border-[var(--color-bg-soft)] last:border-b-0"
              >
                <div className="min-w-0">
                  <strong className="text-xs text-[var(--color-text-primary)] block">
                    {item.name}
                  </strong>
                  <span className="text-xs text-[var(--color-text-secondary)]">
                    {item.quantity}× ({item.weightLabel} · {item.grindLabel})
                  </span>
                </div>
                <span className="font-semibold text-[var(--color-text-primary)] tabular-nums shrink-0">
                  Rp {(item.price * item.quantity).toLocaleString('id-ID')}
                </span>
              </div>
            ))}

            <dl className="pt-2.5 border-t border-[var(--color-border)] space-y-1.5 text-xs">
              <div className="flex justify-between text-[var(--color-text-secondary)]">
                <dt>Subtotal Produk</dt>
                <dd className="tabular-nums">
                  Rp {order.subtotal.toLocaleString('id-ID')}
                </dd>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-[var(--color-success)]">
                  <dt>Diskon ({order.voucherCode || 'Promo'})</dt>
                  <dd className="tabular-nums">
                    - Rp {order.discount.toLocaleString('id-ID')}
                  </dd>
                </div>
              )}
              <div className="flex justify-between text-[var(--color-text-secondary)]">
                <dt>Ongkos Kirim</dt>
                <dd className="tabular-nums">
                  Rp {order.shippingFee.toLocaleString('id-ID')}
                </dd>
              </div>
              {ppnAmount > 0 && (
                <div className="flex justify-between text-[var(--color-text-muted)]">
                  <dt>Termasuk PPN</dt>
                  <dd className="tabular-nums">
                    Rp {ppnAmount.toLocaleString('id-ID')}
                  </dd>
                </div>
              )}
              <div className="flex justify-between font-bold text-base text-[var(--color-text-primary)] pt-2 border-t border-[var(--color-border)]">
                <dt>Total Akhir</dt>
                <dd className="text-[var(--color-text-accent)] tabular-nums">
                  Rp {order.total.toLocaleString('id-ID')}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex items-center justify-between gap-3 bg-white p-3.5 rounded-[12px] border border-[var(--color-border)]">
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-[var(--color-text-primary)] block">
                Validasi Faktur Digital
              </span>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Pindai QR untuk referensi pesanan #{order.orderNumber}.
              </p>
            </div>
            {qrUrl && (
              <img
                src={qrUrl}
                alt={`QR validasi faktur ${order.orderNumber}`}
                width={64}
                height={64}
                className="w-16 h-16 rounded-[8px] border border-[var(--color-border)] shrink-0"
              />
            )}
          </div>
        </div>

        {emailNotice && (
          <div
            role="alert"
            className="mt-3 rounded-[12px] border border-[var(--color-warning)]/30 bg-[var(--color-warning-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-warning)] print:hidden"
          >
            {emailNotice}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 print:hidden">
          <button
            type="button"
            disabled={sendingEmail}
            onClick={handleResendEmail}
            className="min-h-[44px] ptw-btn-surface rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Envelope className="w-4 h-4 text-[var(--color-text-accent)]" aria-hidden="true" />
            <span>{sendingEmail ? 'Mengirim...' : 'Kirim Ulang Email'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="min-h-[44px] ptw-btn-espresso rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <DownloadSimple className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
            <span>Cetak / Unduh PDF</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
