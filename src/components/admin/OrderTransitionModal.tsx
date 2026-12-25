'use client';

import { WarningCircle, X } from '@phosphor-icons/react';
import { useId, useRef, useState } from 'react';
import { extractApiErrorMessage } from '@/components/admin/admin-labels';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';
import type { OrderDetail, OrderStatus } from '@/lib/types/domain';

export interface OrderTransitionModalProps {
  order: OrderDetail | null;
  targetStatus: OrderStatus | null;
  triggerElement?: HTMLElement | null;
  onClose: () => void;
  onUpdated: (order: OrderDetail) => void;
}

function getConfirmActionMeta(targetStatus: OrderStatus): {
  label: string;
  className: string;
} {
  if (targetStatus === 'Dikirim') {
    return {
      label: 'Konfirmasi Pengiriman',
      className:
        'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] hover:bg-[var(--btn-primary-hover)] hover:text-white',
    };
  }
  if (targetStatus === 'Dibatalkan') {
    return {
      label: 'Konfirmasi Pembatalan',
      className:
        'bg-[var(--color-danger)] text-[var(--ptw-ivory-50)] hover:opacity-95',
    };
  }
  if (targetStatus === 'Kedaluwarsa') {
    return {
      label: 'Tandai Kedaluwarsa',
      className:
        'bg-[var(--color-danger)] text-[var(--ptw-ivory-50)] hover:opacity-95',
    };
  }
  if (targetStatus === 'Selesai') {
    return {
      label: 'Selesaikan Pesanan',
      className:
        'bg-[var(--color-success)] text-[var(--ptw-ivory-50)] hover:opacity-95',
    };
  }
  return {
    label: `Ubah ke ${targetStatus}`,
    className:
      'bg-[var(--btn-secondary-bg)] text-[var(--btn-secondary-fg)] hover:bg-[var(--color-bg-anchor-deep)]',
  };
}

function OrderTransitionDialog({
  order,
  targetStatus,
  triggerElement,
  onCaptureOpener,
  onClose,
  onUpdated,
}: {
  order: OrderDetail;
  targetStatus: OrderStatus;
  triggerElement?: HTMLElement | null;
  onCaptureOpener: (opener: HTMLElement | null) => void;
  onClose: () => void;
  onUpdated: (order: OrderDetail) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useDialogKeyTrap({
    dialogRef,
    initialFocusRef: closeButtonRef,
    triggerElement,
    onCaptureOpener,
    onClose,
  });

  const [courierName, setCourierName] = useState(order.courierName ?? '');
  const [trackingNumber, setTrackingNumber] = useState(
    order.trackingNumber ?? '',
  );
  const [cancelReason, setCancelReason] = useState('');
  const [note, setNote] = useState('');
  const [confirmManualPayment, setConfirmManualPayment] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<
    'courierName' | 'trackingNumber' | 'cancelReason' | 'note' | null
  >(null);

  const requiresManualPaymentConfirm =
    targetStatus === 'Baru' &&
    order.status === 'Menunggu Pembayaran' &&
    order.paymentStatus === 'unpaid' &&
    order.paymentProvider !== 'cod_pickup';

  const confirmMeta = getConfirmActionMeta(targetStatus);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedCourier = courierName.trim();
    const trimmedTracking = trackingNumber.trim();
    const trimmedCancel = cancelReason.trim();
    const trimmedNote = note.trim();

    if (targetStatus === 'Dikirim') {
      if (!trimmedCourier) {
        setInvalidField('courierName');
        setErrorMessage('Nama kurir wajib diisi saat status Dikirim.');
        return;
      }
      if (!trimmedTracking) {
        setInvalidField('trackingNumber');
        setErrorMessage('Nomor resi wajib diisi saat status Dikirim.');
        return;
      }
    }

    if (targetStatus === 'Dibatalkan' && !trimmedCancel) {
      setInvalidField('cancelReason');
      setErrorMessage('Alasan pembatalan wajib diisi.');
      return;
    }

    if (requiresManualPaymentConfirm) {
      if (!confirmManualPayment || !trimmedNote) {
        setInvalidField('note');
        setErrorMessage(
          'Centang konfirmasi verifikasi pembayaran manual dan isi catatan bukti transfer/QRIS.',
        );
        return;
      }
    }

    const requestBody: Record<string, string | boolean> = {
      status: targetStatus,
    };
    if (requiresManualPaymentConfirm) {
      requestBody.confirmManualPayment = true;
    }
    if (targetStatus === 'Dikirim') {
      requestBody.courierName = trimmedCourier;
      requestBody.trackingNumber = trimmedTracking;
    }
    if (targetStatus === 'Dibatalkan') {
      requestBody.cancelReason = trimmedCancel;
    }
    if (trimmedNote) {
      requestBody.note = trimmedNote;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setInvalidField(null);

    try {
      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.id)}/status`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
        },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        order?: OrderDetail;
        error?: string;
      };
      if (!response.ok || !payload.order) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memperbarui status pesanan.'),
        );
      }

      onUpdated(payload.order);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui status pesanan.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overscroll-contain p-0 sm:items-center sm:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Tutup dialog ubah status"
        onClick={onClose}
        className="fixed inset-0 bg-[var(--color-bg-anchor-deep)]/65"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 max-h-[90dvh] w-full overflow-y-auto rounded-t-[var(--ptw-radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[var(--ptw-shadow-float)] sm:max-w-lg sm:rounded-[var(--ptw-radius-lg)] sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] pb-4">
          <div className="space-y-1">
            <h2
              id={titleId}
              className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]"
            >
              Ubah Status Pesanan
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              <strong className="tabular-nums text-[var(--color-text-primary)]">
                {order.id}
              </strong>{' '}
              ({order.customerName})
            </p>
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">
              {order.status} ke <strong>{targetStatus}</strong>
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Tutup dialog ubah status"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/40 bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-border)]"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="mt-4 space-y-4">
          {targetStatus === 'Dibatalkan' && (
            <div className="flex items-start gap-2.5 rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-3 text-xs leading-relaxed text-[var(--color-danger)]">
              <WarningCircle
                size={18}
                weight="bold"
                aria-hidden="true"
                className="mt-0.5 shrink-0"
              />
              <p className="font-semibold">
                Stok akan otomatis dikembalikan ke inventaris untuk seluruh
                item pada pesanan ini.
                {order.paymentStatus === 'paid'
                  ? ' Status pembayaran juga akan diubah menjadi REFUNDED dan wajib ditindaklanjuti refundnya.'
                  : ''}
              </p>
            </div>
          )}

          {targetStatus === 'Kedaluwarsa' && (
            <div className="flex items-start gap-2.5 rounded-[var(--ptw-radius-sm)] border border-[var(--color-warning)]/45 bg-[var(--color-warning-bg)] p-3 text-xs leading-relaxed text-[var(--color-warning)]">
              <WarningCircle
                size={18}
                weight="bold"
                aria-hidden="true"
                className="mt-0.5 shrink-0"
              />
              <p className="font-semibold">
                Pesanan akan ditandai kedaluwarsa dan stok otomatis dikembalikan
                ke inventaris.
              </p>
            </div>
          )}

          {requiresManualPaymentConfirm && (
            <div className="space-y-2 rounded-[var(--ptw-radius-sm)] border border-[var(--color-warning)]/45 bg-[var(--color-warning-bg)] p-3 text-xs text-[var(--color-text-primary)]">
              <p className="font-semibold text-[var(--color-warning)]">
                Perhatian: Pembayaran online belum terverifikasi otomatis oleh
                gateway.
              </p>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmManualPayment}
                  onChange={(e) => {
                    setConfirmManualPayment(e.target.checked);
                    setErrorMessage(null);
                  }}
                  className="mt-0.5 h-4 w-4 accent-[var(--btn-primary-bg)]"
                />
                <span>
                  Saya telah memeriksa bukti pembayaran secara manual dan
                  menyetujui pesanan ini ditandai <strong>PAID</strong>.
                </span>
              </label>
            </div>
          )}

          {targetStatus === 'Dikirim' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="transition-courier-name"
                  className="block text-sm font-semibold text-[var(--color-text-primary)]"
                >
                  Nama Kurir
                </label>
                <input
                  id="transition-courier-name"
                  type="text"
                  maxLength={120}
                  aria-invalid={invalidField === 'courierName'}
                  value={courierName}
                  onChange={(e) => {
                    setCourierName(e.target.value);
                    setErrorMessage(null);
                    setInvalidField(null);
                  }}
                  placeholder="Contoh: Kurir In-House Patawi"
                  className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2 text-sm text-[var(--color-text-primary)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="transition-tracking-number"
                  className="block text-sm font-semibold text-[var(--color-text-primary)]"
                >
                  Nomor Resi
                </label>
                <input
                  id="transition-tracking-number"
                  type="text"
                  maxLength={120}
                  aria-invalid={invalidField === 'trackingNumber'}
                  value={trackingNumber}
                  onChange={(e) => {
                    setTrackingNumber(e.target.value);
                    setErrorMessage(null);
                    setInvalidField(null);
                  }}
                  placeholder="Contoh: PTW123456789"
                  className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2 text-sm tabular-nums text-[var(--color-text-primary)]"
                />
              </div>
            </div>
          )}

          {targetStatus === 'Dibatalkan' && (
            <div className="space-y-1.5">
              <label
                htmlFor="transition-cancel-reason"
                className="block text-sm font-semibold text-[var(--color-text-primary)]"
              >
                Alasan Pembatalan
              </label>
              <textarea
                id="transition-cancel-reason"
                rows={3}
                maxLength={500}
                aria-invalid={invalidField === 'cancelReason'}
                value={cancelReason}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  setErrorMessage(null);
                  setInvalidField(null);
                }}
                placeholder="Contoh: Permintaan pelanggan melalui WhatsApp"
                className="w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="transition-note"
              className="block text-sm font-semibold text-[var(--color-text-primary)]"
            >
              Catatan Internal / Log (Opsional)
            </label>
            <input
              id="transition-note"
              type="text"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Catatan tambahan untuk riwayat status"
              className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--color-danger)]"
            >
              {errorMessage}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--color-border)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className={`inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] px-5 py-2 text-sm font-semibold transition-colors duration-150 ${confirmMeta.className}`}
            >
              {isSubmitting ? 'Memproses...' : confirmMeta.label}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function OrderTransitionModal({
  order,
  targetStatus,
  triggerElement,
  onClose,
  onUpdated,
}: OrderTransitionModalProps) {
  const isOpen = order !== null && targetStatus !== null;
  const captureOpener = useDialogFocusRestore(isOpen, triggerElement);

  if (!order || !targetStatus) {
    return null;
  }

  return (
    <OrderTransitionDialog
      key={`${order.id}-${targetStatus}`}
      order={order}
      targetStatus={targetStatus}
      triggerElement={triggerElement}
      onCaptureOpener={captureOpener}
      onClose={onClose}
      onUpdated={onUpdated}
    />
  );
}
