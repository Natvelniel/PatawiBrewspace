'use client';

import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle,
  FileText,
  NavigationArrow,
  House,
  Envelope,
} from '@phosphor-icons/react';
import type { BrewOrderView } from '@/context/BrewSpaceProvider';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';
import { InvoiceModal } from './InvoiceModal';

interface OrderConfirmationModalProps {
  order: BrewOrderView;
  onTrack: () => void;
  onHome: () => void;
}

export const OrderConfirmationModal: React.FC<OrderConfirmationModalProps> = ({
  order,
  onTrack,
  onHome,
}) => {
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const captureOpener = useDialogFocusRestore(true);

  useDialogKeyTrap({
    dialogRef,
    onCaptureOpener: captureOpener,
    onClose: showInvoiceModal ? () => setShowInvoiceModal(false) : onTrack,
  });

  const courierLabel =
    order.courierService === 'pickup'
      ? 'Self Pick-up di Roastery Purwokerto Utara'
      : order.courierService === 'jne_yes'
        ? 'JNE YES (Next Day Delivery)'
        : order.courierService === 'jne_reg'
          ? 'JNE Regular (Estimasi 2–3 Hari)'
          : 'Kurir In-House (Area Purwokerto)';

  const customerEmail = order.customerInfo.email.trim();

  if (typeof document === 'undefined') return null;

  return (
    <>
      {createPortal(
        <div
          className="fixed inset-0 z-[100] h-[100dvh] w-screen flex items-center justify-center p-4 bg-[#160C07]/70 backdrop-blur-[2px] overscroll-contain ptw-backdrop-in"
          onClick={onTrack}
        >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ptw-order-confirm-title"
          className="bg-[var(--color-bg-soft)] rounded-[28px] max-w-[440px] w-full p-5 ptw-surface-modal text-center max-h-[92dvh] overflow-y-auto overscroll-contain touch-auto font-sans ptw-modal-in"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mx-auto w-14 h-14 rounded-full bg-[var(--color-success-bg)] border border-[var(--color-success)]/30 flex items-center justify-center text-[var(--color-success)] mb-3">
            <CheckCircle className="w-8 h-8" aria-hidden="true" />
          </div>

          <span className="inline-flex items-center text-xs font-bold text-[var(--color-success)] bg-[var(--color-success-bg)] px-3 py-1 rounded-full mb-2">
            {order.isPaymentVerified
              ? 'Pembayaran Terverifikasi'
              : 'Pesanan Diterima'}
          </span>

          <h2
            id="ptw-order-confirm-title"
            className="font-serif text-2xl font-bold text-[var(--color-text-primary)] leading-tight"
          >
            Pesanan Diterima Roastery
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] mt-1.5 leading-relaxed">
            Pesanan <span className="font-semibold tabular-nums">#{order.orderNumber}</span>{' '}
            telah masuk ke antrean Patawi Coffee Roastery Purwokerto Utara.
          </p>

          {customerEmail && (
            <div className="mt-4 bg-white p-3.5 rounded-[12px] border border-[var(--color-border)] text-left space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-text-primary)]">
                <Envelope className="w-4 h-4 text-[var(--color-text-accent)] shrink-0" aria-hidden="true" />
                <span>Invoice Digital Diterbitkan</span>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                Tersedia untuk alamat email:{' '}
                <strong className="text-[var(--color-text-primary)] break-all font-semibold">
                  {customerEmail}
                </strong>
              </p>
            </div>
          )}

          <dl className="mt-3 bg-white p-4 rounded-[12px] border border-[var(--color-border)] text-left space-y-2.5 text-xs">
            <div className="flex justify-between items-center gap-2 pb-2 border-b border-[var(--color-border)]">
              <dt className="text-[var(--color-text-muted)]">Nomor Pesanan</dt>
              <dd className="font-mono font-bold text-[var(--color-text-primary)] tabular-nums">
                #{order.orderNumber}
              </dd>
            </div>

            <div className="flex justify-between items-center gap-2 pb-2 border-b border-[var(--color-border)]">
              <dt className="text-[var(--color-text-muted)]">Penerima</dt>
              <dd className="font-semibold text-[var(--color-text-primary)] text-right">
                {order.customerInfo.name}
                {order.customerInfo.isGuest && (
                  <span className="text-[var(--color-text-muted)] font-normal ml-1">
                    (Tamu)
                  </span>
                )}
              </dd>
            </div>

            <div className="flex justify-between items-center gap-2 pb-2 border-b border-[var(--color-border)]">
              <dt className="text-[var(--color-text-muted)]">Pengiriman</dt>
              <dd className="font-semibold text-[var(--color-text-primary)] text-right">
                {courierLabel}
              </dd>
            </div>

            <div className="flex justify-between items-center gap-2 pt-0.5">
              <dt className="font-bold text-[var(--color-text-secondary)]">
                Total Pembayaran
              </dt>
              <dd className="text-lg font-bold text-[var(--color-text-accent)] tabular-nums">
                Rp {order.total.toLocaleString('id-ID')}
              </dd>
            </div>
          </dl>

          <div className="mt-5 space-y-2">
            <button
              type="button"
              onClick={() => setShowInvoiceModal(true)}
              className="w-full min-h-[44px] ptw-btn-surface rounded-full font-semibold text-xs inline-flex items-center justify-center gap-2"
            >
              <FileText className="w-4 h-4 text-[var(--color-text-accent)]" aria-hidden="true" />
              <span>Lihat Invoice Resmi</span>
            </button>

            <button
              type="button"
              onClick={onTrack}
              className="w-full min-h-[46px] ptw-btn-espresso rounded-full font-semibold text-sm inline-flex items-center justify-center gap-2"
            >
              <NavigationArrow className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
              <span>Lacak Pesanan</span>
            </button>

            <button
              type="button"
              onClick={onHome}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            >
              <House className="w-4 h-4" aria-hidden="true" />
              <span>Kembali ke Beranda</span>
            </button>
          </div>
        </div>
      </div>,
        document.body,
      )}

      {showInvoiceModal && (
        <InvoiceModal
          order={order}
          onClose={() => setShowInvoiceModal(false)}
        />
      )}
    </>
  );
};
