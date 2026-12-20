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
      className="rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-3.5 sm:px-5"
    >
      <h2 id="store-toggle-heading" className="sr-only">
        Kontrol Operasional Toko
      </h2>

      <form noValidate onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={isOpen}
              aria-label="Status Toko: Buka atau Tutup"
              onClick={() => updateDraft(!isOpen, closedMessage)}
              className="group inline-flex min-h-[44px] items-center gap-2.5 rounded-[var(--ptw-radius-md)] pr-2 text-left transition-colors duration-150"
            >
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ${
                  isOpen
                    ? 'bg-[var(--color-success)]'
                    : 'bg-[var(--color-danger)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-[var(--ptw-ivory-50)] transition-transform duration-150 ${
                    isOpen ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
                  {isOpen ? (
                    <Storefront
                      size={15}
                      weight="bold"
                      aria-hidden="true"
                      className="text-[var(--color-success)]"
                    />
                  ) : (
                    <Clock
                      size={15}
                      weight="bold"
                      aria-hidden="true"
                      className="text-[var(--color-danger)]"
                    />
                  )}
                  <span>{isOpen ? 'Toko Buka' : 'Toko Tutup'}</span>
                </span>
                <span className="text-xs text-[var(--color-text-secondary)]">
                  Storefront &amp; QR Menu
                </span>
              </span>
            </button>
          </div>

          <div className="hidden h-8 w-px shrink-0 bg-[var(--color-border)] lg:block" aria-hidden="true" />

          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="store-closed-message"
              className="shrink-0 text-xs font-semibold text-[var(--color-text-secondary)]"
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
              className="min-h-[44px] min-w-0 flex-1 rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-soft)] px-3.5 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:bg-[var(--color-bg-surface)]"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            aria-busy={isSaving}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-white"
          >
            {isSaving ? 'Menyimpan...' : 'Simpan Status'}
          </button>
        </div>

        {errorMessage && (
          <p
            role="alert"
            className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/35 bg-[var(--color-danger-bg)] px-3.5 py-2 text-xs font-medium text-[var(--color-danger)]"
          >
            {errorMessage}
          </p>
        )}

        {feedbackMessage && (
          <p
            role="status"
            className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-success)]/35 bg-[var(--color-success-bg)] px-3.5 py-2 text-xs font-medium text-[var(--color-success)]"
          >
            {feedbackMessage}
          </p>
        )}
      </form>
    </section>
  );
}
