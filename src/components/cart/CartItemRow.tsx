'use client';

import { Minus, Plus, Trash } from '@phosphor-icons/react';
import { useState } from 'react';
import type { CartActionResult, CartItem } from '@/components/cart/CartProvider';
import { formatGrams, formatRupiah } from '@/lib/format';

export interface CartItemRowProps {
  item: CartItem;
  isMemberActive: boolean;
  otherGrindsQty: number;
  remainingVariantStock: number;
  onUpdateQty: (key: string, nextQty: number) => CartActionResult;
  onRemove: (key: string) => void;
}

const FALLBACK_IMAGE = '/img/placeholder-bean.svg';

export function CartItemRow({
  item,
  isMemberActive,
  otherGrindsQty,
  remainingVariantStock,
  onUpdateQty,
  onRemove,
}: CartItemRowProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  const imgSrc =
    item.imageUrl && item.imageUrl !== failedImageUrl
      ? item.imageUrl
      : FALLBACK_IMAGE;

  const activeUnitPrice = isMemberActive ? item.priceMember : item.priceRegular;
  const lineTotal = activeUnitPrice * item.qty;
  const itemLabel = `${item.productName} ${formatGrams(item.sizeGrams)} ${item.grindProfile}`;

  const handleQtyChange = (nextQty: number) => {
    const result = onUpdateQty(item.key, nextQty);
    if (!result.ok && result.error) {
      setRowError(result.error);
      return;
    }
    setRowError(null);
  };

  return (
    <article
      data-cart-key={item.key}
      className="flex flex-col gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 sm:p-4"
    >
      <div className="flex items-start gap-3">
        <img
          src={imgSrc}
          alt={item.productName}
          width={64}
          height={64}
          onError={() => {
            if (item.imageUrl && imgSrc !== FALLBACK_IMAGE) {
              setFailedImageUrl(item.imageUrl);
            }
          }}
          className="h-16 w-16 shrink-0 rounded-[var(--ptw-radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)] object-cover"
        />

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold leading-snug text-[var(--color-text-primary)] sm:text-lg">
                {item.productName}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2 py-0.5 font-semibold tabular-nums text-[var(--color-text-primary)]">
                  {formatGrams(item.sizeGrams)}
                </span>
                <span className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2 py-0.5 font-medium text-[var(--color-text-secondary)]">
                  {item.grindProfile}
                </span>
              </div>
            </div>

            <div className="text-right">
              <p className="text-base font-bold tabular-nums text-[var(--color-text-primary)]">
                {formatRupiah(lineTotal)}
              </p>
              {isMemberActive && item.priceMember < item.priceRegular ? (
                <p className="text-xs tabular-nums text-[var(--color-text-accent)]">
                  {formatRupiah(item.priceMember)} / bungkus
                </p>
              ) : (
                <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                  {formatRupiah(item.priceRegular)} / bungkus
                </p>
              )}
            </div>
          </div>

          <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
            {remainingVariantStock > 0
              ? `Sisa stok tersedia: ${remainingVariantStock}`
              : 'Maksimal stok varian tercapai'}
            {otherGrindsQty > 0
              ? ` (${otherGrindsQty} bungkus di gilingan lain)`
              : ''}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={item.qty <= 1}
            aria-label={`Kurangi jumlah ${itemLabel}`}
            onClick={() => handleQtyChange(item.qty - 1)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/50 bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
          >
            <Minus size={18} weight="bold" aria-hidden="true" />
          </button>

          <span
            aria-live="polite"
            className="min-w-[2.5rem] text-center text-base font-bold tabular-nums text-[var(--color-text-primary)]"
          >
            {item.qty}
          </span>

          <button
            type="button"
            disabled={remainingVariantStock <= 0}
            aria-label={`Tambah jumlah ${itemLabel}`}
            onClick={() => handleQtyChange(item.qty + 1)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/50 bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
          >
            <Plus size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          aria-label={`Hapus ${itemLabel}`}
          onClick={() => onRemove(item.key)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/35 bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-danger)] transition-colors duration-150 hover:bg-[var(--color-danger-bg)]"
        >
          <Trash size={16} aria-hidden="true" />
          <span>Hapus</span>
        </button>
      </div>

      {rowError && (
        <p
          role="status"
          className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-warning-bg)] px-3 py-2 text-xs font-medium text-[var(--color-warning)]"
        >
          {rowError}
        </p>
      )}
    </article>
  );
}
