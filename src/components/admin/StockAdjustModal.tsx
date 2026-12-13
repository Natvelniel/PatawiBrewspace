'use client';

import { X } from '@phosphor-icons/react';
import { useId, useRef, useState } from 'react';
import {
  extractApiErrorMessage,
  STOCK_REASON_LABELS,
} from '@/components/admin/admin-labels';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';
import { formatGrams } from '@/lib/format';
import {
  STOCK_ADJUST_REASONS,
  type ProductVariantDto,
  type StockAdjustReason,
  type StockMovementDto,
} from '@/lib/types/domain';

export interface StockAdjustTarget {
  variantId: string;
  productName: string;
  sku: string;
  sizeGrams: number;
  currentStock: number;
}

export interface StockAdjustModalProps {
  target: StockAdjustTarget | null;
  triggerElement?: HTMLElement | null;
  onClose: () => void;
  onAdjusted: (result: {
    variant: ProductVariantDto;
    movement: StockMovementDto;
  }) => void;
}

const QUICK_DELTAS = [-5, -1, 1, 5, 10] as const;

function StockAdjustDialog({
  target,
  triggerElement,
  onCaptureOpener,
  onClose,
  onAdjusted,
}: {
  target: StockAdjustTarget;
  triggerElement?: HTMLElement | null;
  onCaptureOpener: (opener: HTMLElement | null) => void;
  onClose: () => void;
  onAdjusted: StockAdjustModalProps['onAdjusted'];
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

  const [deltaText, setDeltaText] = useState<string>('1');
  const [reason, setReason] = useState<StockAdjustReason>('admin_adjust');
  const [note, setNote] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const parsedDelta = Number(deltaText);
  const isValidInt = deltaText.trim() !== '' && Number.isInteger(parsedDelta);
  const projectedStock = isValidInt
    ? target.currentStock + parsedDelta
    : target.currentStock;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    if (!isValidInt || parsedDelta === 0) {
      setErrorMessage('Perubahan stok (delta) harus bilangan bulat dan tidak boleh 0.');
      return;
    }
    if (target.currentStock + parsedDelta < 0) {
      setErrorMessage('Stok akhir tidak boleh kurang dari 0.');
      return;
    }
    const trimmedNote = note.trim();
    if (!trimmedNote) {
      setErrorMessage('Catatan mutasi wajib diisi untuk buku besar stok.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const response = await fetch(
        `/api/admin/variants/${encodeURIComponent(target.variantId)}/stock`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            delta: parsedDelta,
            reason,
            note: trimmedNote,
          }),
        },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        variant?: ProductVariantDto;
        movement?: StockMovementDto;
        error?: string;
      };
      if (!response.ok || !payload.variant || !payload.movement) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memperbarui stok varian.'),
        );
      }
      onAdjusted({ variant: payload.variant, movement: payload.movement });
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memperbarui stok varian.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overscroll-contain p-0 sm:items-center sm:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Tutup penyesuaian stok"
        onClick={onClose}
        className="fixed inset-0 bg-[var(--color-bg-anchor-deep)]/65"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 max-h-[90dvh] w-full overflow-y-auto rounded-t-[var(--ptw-radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[var(--ptw-shadow-float)] sm:max-w-md sm:rounded-[var(--ptw-radius-lg)] sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] pb-4">
          <div className="space-y-1">
            <h2
              id={titleId}
              className="font-display text-xl font-bold text-[var(--color-text-primary)]"
            >
              Penyesuaian Stok Varian
            </h2>
            <p className="text-sm font-medium text-[var(--color-text-secondary)]">
              {target.productName} ({formatGrams(target.sizeGrams)})
            </p>
            <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
              SKU: {target.sku} | Stok saat ini: {target.currentStock}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Tutup penyesuaian stok"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/40 bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-border)]"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="stock-delta-input"
              className="block text-sm font-semibold text-[var(--color-text-primary)]"
            >
              Perubahan Stok (Delta +/-)
            </label>
            <div className="flex flex-wrap gap-2">
              {QUICK_DELTAS.map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => {
                    const current = isValidInt ? parsedDelta : 0;
                    setDeltaText(String(current + step));
                    setErrorMessage(null);
                  }}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-canvas)] px-3 text-xs font-bold tabular-nums text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-border)]"
                >
                  {step > 0 ? `+${step}` : step}
                </button>
              ))}
            </div>
            <input
              id="stock-delta-input"
              type="number"
              step={1}
              value={deltaText}
              onChange={(e) => {
                setDeltaText(e.target.value);
                setErrorMessage(null);
              }}
              className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2 text-sm font-semibold tabular-nums text-[var(--color-text-primary)]"
            />
            <p
              className={`text-xs font-medium tabular-nums ${
                projectedStock < 0
                  ? 'text-[var(--color-danger)]'
                  : 'text-[var(--color-text-secondary)]'
              }`}
            >
              Perkiraan stok setelah mutasi: {projectedStock}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="stock-reason-select"
              className="block text-sm font-semibold text-[var(--color-text-primary)]"
            >
              Alasan Mutasi
            </label>
            <select
              id="stock-reason-select"
              value={reason}
              onChange={(e) => setReason(e.target.value as StockAdjustReason)}
              className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2 text-sm text-[var(--color-text-primary)]"
            >
              {STOCK_ADJUST_REASONS.map((item) => (
                <option key={item} value={item}>
                  {STOCK_REASON_LABELS[item]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="stock-note-input"
              className="block text-sm font-semibold text-[var(--color-text-primary)]"
            >
              Catatan Mutasi
            </label>
            <textarea
              id="stock-note-input"
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setErrorMessage(null);
              }}
              placeholder="Contoh: Tambah stok hasil sangrai pagi"
              className="w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)]"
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
              disabled={isSaving}
              aria-busy={isSaving}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-5 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
            >
              {isSaving ? 'Menyimpan...' : 'Simpan Penyesuaian'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function StockAdjustModal({
  target,
  triggerElement,
  onClose,
  onAdjusted,
}: StockAdjustModalProps) {
  const captureOpener = useDialogFocusRestore(target !== null, triggerElement);

  if (!target) {
    return null;
  }

  return (
    <StockAdjustDialog
      key={target.variantId}
      target={target}
      triggerElement={triggerElement}
      onCaptureOpener={captureOpener}
      onClose={onClose}
      onAdjusted={onAdjusted}
    />
  );
}
