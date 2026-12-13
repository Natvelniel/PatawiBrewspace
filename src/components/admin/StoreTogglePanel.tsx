'use client';

import { Clock, Storefront } from '@phosphor-icons/react';
import { useState } from 'react';
import { extractApiErrorMessage } from '@/components/admin/admin-labels';
import type { StoreStatusDto } from '@/lib/types/domain';

export interface StoreTogglePanelProps {
  initialStatus: StoreStatusDto;
  onUpdated?: (nextStatus: StoreStatusDto) => void;
}

interface StoreToggleDraft {
  baseIsOpen: boolean;
  baseClosedMessage: string;
  isOpen: boolean;
  closedMessage: string;
}

interface StoreToggleFeedback {
  forIsOpen: boolean;
  forClosedMessage: string;
  message: string;
}

export function StoreTogglePanel({
  initialStatus,
  onUpdated,
}: StoreTogglePanelProps) {
  const [draft, setDraft] = useState<StoreToggleDraft | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<StoreToggleFeedback | null>(null);

  const activeDraft =
    draft &&
    draft.baseIsOpen === initialStatus.is_open &&
    draft.baseClosedMessage === initialStatus.closed_message
      ? draft
      : null;

  const isOpen = activeDraft ? activeDraft.isOpen : initialStatus.is_open;
  const closedMessage = activeDraft
    ? activeDraft.closedMessage
    : initialStatus.closed_message;

  const feedbackMessage =
    feedback &&
    feedback.forIsOpen === isOpen &&
    feedback.forClosedMessage === closedMessage
      ? feedback.message
      : null;

  const updateDraft = (nextIsOpen: boolean, nextClosedMessage: string) => {
    setDraft({
      baseIsOpen: initialStatus.is_open,
      baseClosedMessage: initialStatus.closed_message,
      isOpen: nextIsOpen,
      closedMessage: nextClosedMessage,
    });
    setErrorMessage(null);
    setFeedback(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    const trimmedMsg = closedMessage.trim();
    if (!trimmedMsg) {
      setErrorMessage('Pesan saat toko tutup wajib diisi.');
      setFeedback(null);
      return;
    }
    if (trimmedMsg.length > 500) {
      setErrorMessage('Pesan saat toko tutup maksimal 500 karakter.');
      setFeedback(null);
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeStatus: {
            is_open: isOpen,
            closed_message: trimmedMsg,
          },
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        storeStatus?: StoreStatusDto;
        error?: string;
      };
      if (!response.ok || !payload.storeStatus) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal menyimpan status toko.'),
        );
      }

      const saved = payload.storeStatus;
      setDraft({
        baseIsOpen: initialStatus.is_open,
        baseClosedMessage: initialStatus.closed_message,
        isOpen: saved.is_open,
        closedMessage: saved.closed_message,
      });
      setFeedback({
        forIsOpen: saved.is_open,
        forClosedMessage: saved.closed_message,
        message: saved.is_open
          ? 'Status toko berhasil disimpan: Toko Buka.'
          : 'Status toko berhasil disimpan: Toko Tutup.',
      });
      onUpdated?.(saved);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan status toko.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="store-toggle-heading"
      className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="store-toggle-heading"
            className="font-display text-xl font-bold text-[var(--color-text-primary)]"
          >
            Kontrol Operasional Toko
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Atur apakah pelanggan dapat membuat pesanan baru di storefront dan
            QR Menu.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-[var(--ptw-radius-sm)] px-3 py-1.5 text-xs font-bold ${
            isOpen
              ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
              : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
          }`}
        >
          {isOpen ? (
            <>
              <Storefront size={15} weight="bold" aria-hidden="true" />
              <span>Buka</span>
            </>
          ) : (
            <>
              <Clock size={15} weight="bold" aria-hidden="true" />
              <span>Tutup</span>
            </>
          )}
        </span>
      </div>

      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={isOpen}
            aria-label="Status Toko: Buka atau Tutup"
            onClick={() => updateDraft(!isOpen, closedMessage)}
            className={`inline-flex min-h-[44px] items-center gap-2.5 rounded-[var(--ptw-radius-md)] px-4 py-2.5 text-sm font-semibold text-[var(--ptw-ivory-50)] transition-colors duration-150 ${
              isOpen
                ? 'bg-[var(--color-success)] hover:opacity-95'
                : 'bg-[var(--color-danger)] hover:opacity-95'
            }`}
          >
            {isOpen ? (
              <Storefront size={18} weight="bold" aria-hidden="true" />
            ) : (
              <Clock size={18} weight="bold" aria-hidden="true" />
            )}
            <span>
              {isOpen ? 'Status Toko: Buka' : 'Status Toko: Tutup Sementara'}
            </span>
          </button>
          <span className="text-xs text-[var(--color-text-secondary)]">
            Klik tombol untuk mengubah status, lalu tekan Simpan Status.
          </span>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="store-closed-message"
            className="block text-sm font-semibold text-[var(--color-text-primary)]"
          >
            Pesan Saat Toko Tutup
          </label>
          <input
            id="store-closed-message"
            type="text"
            maxLength={500}
            value={closedMessage}
            onChange={(e) => updateDraft(isOpen, e.target.value)}
            placeholder="Contoh: Sedang full roasting, buka kembali pukul 14.00"
            className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2 text-sm text-[var(--color-text-primary)]"
          />
          <p className="text-xs text-[var(--color-text-secondary)]">
            Ditampilkan di banner atas toko dan checkout saat status toko ditutup.
          </p>
        </div>

        {errorMessage && (
          <p
            role="alert"
            className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--color-danger)]"
          >
            {errorMessage}
          </p>
        )}

        {feedbackMessage && (
          <p
            role="status"
            className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-success)]/40 bg-[var(--color-success-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--color-success)]"
          >
            {feedbackMessage}
          </p>
        )}

        <div>
          <button
            type="submit"
            disabled={isSaving}
            aria-busy={isSaving}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
          >
            {isSaving ? 'Menyimpan...' : 'Simpan Status'}
          </button>
        </div>
      </form>
    </section>
  );
}
