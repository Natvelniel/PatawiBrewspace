'use client';

import { ArrowClockwise, SealCheck, Truck } from '@phosphor-icons/react';
import type { CartItem } from '@/components/cart/CartProvider';
import { formatGrams, formatRupiah } from '@/lib/format';
import type { ShippingQuoteResult } from '@/lib/types/domain';

export interface ShippingQuoteSummaryProps {
  items: CartItem[];
  isMemberActive: boolean;
  subtotalRegular: number;
  activeSubtotal: number;
  quote: ShippingQuoteResult | null;
  isLoadingQuote: boolean;
  quoteError: string | null;
  onRetryQuote: () => void;
}

export function ShippingQuoteSummary({
  items,
  isMemberActive,
  subtotalRegular,
  activeSubtotal,
  quote,
  isLoadingQuote,
  quoteError,
  onRetryQuote,
}: ShippingQuoteSummaryProps) {
  const memberSavings = Math.max(0, subtotalRegular - activeSubtotal);
  const grandTotal = quote ? activeSubtotal + quote.shippingCost : null;

  return (
    <aside
      aria-label="Ringkasan pesanan dan ongkos kirim"
      className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
        <h2 className="font-display text-lg font-bold text-[var(--color-text-primary)]">
          Ringkasan Pesanan
        </h2>
        {isMemberActive && (
          <span className="inline-flex items-center gap-1 rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-anchor)] px-2 py-0.5 text-xs font-semibold text-[var(--color-accent)]">
            <SealCheck size={14} weight="fill" aria-hidden="true" />
            <span>Member B2B</span>
          </span>
        )}
      </div>

      <ul className="divide-y divide-[var(--color-border)] text-sm">
        {items.map((item) => {
          const unitPrice = isMemberActive
            ? item.priceMember
            : item.priceRegular;
          return (
            <li
              key={item.key}
              className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[var(--color-text-primary)]">
                  {item.productName}
                </p>
                <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                  {formatGrams(item.sizeGrams)} | {item.grindProfile} |{' '}
                  {item.qty} x {formatRupiah(unitPrice)}
                </p>
              </div>
              <span className="shrink-0 font-semibold tabular-nums text-[var(--color-text-primary)]">
                {formatRupiah(unitPrice * item.qty)}
              </span>
            </li>
          );
        })}
      </ul>

      <dl className="space-y-2.5 border-t border-[var(--color-border)] pt-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--color-text-secondary)]">Subtotal Produk</dt>
          <dd className="font-semibold tabular-nums text-[var(--color-text-primary)]">
            {formatRupiah(activeSubtotal)}
          </dd>
        </div>

        {isMemberActive && memberSavings > 0 && (
          <div className="flex items-center justify-between gap-2 text-[var(--color-text-accent)]">
            <dt>Hemat Member B2B</dt>
            <dd className="font-semibold tabular-nums">
              -{formatRupiah(memberSavings)}
            </dd>
          </div>
        )}

        <div className="border-t border-[var(--color-border)] pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <dt className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]">
              <Truck size={16} aria-hidden="true" />
              <span>Ongkos Kirim</span>
            </dt>
            <dd className="font-semibold tabular-nums text-[var(--color-text-primary)]">
              {isLoadingQuote ? (
                <span className="inline-block h-4 w-20 rounded bg-[var(--color-border)]/70 align-middle" />
              ) : quoteError ? (
                <span className="text-xs text-[var(--color-danger)]">
                  Gagal hitung
                </span>
              ) : quote ? (
                formatRupiah(quote.shippingCost)
              ) : (
                <span className="text-xs text-[var(--color-text-secondary)]">
                  Belum dihitung
                </span>
              )}
            </dd>
          </div>

          {/* Reserve consistent vertical space across loading, quote, and retry states to avoid layout shift. */}
          <div className="mt-1.5 min-h-[56px]">
            {isLoadingQuote ? (
              <p
                role="status"
                className="text-xs text-[var(--color-text-secondary)]"
              >
                Menghitung estimasi ongkos kirim...
              </p>
            ) : quoteError ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--ptw-radius-sm)] bg-[var(--color-danger-bg)] px-2.5 py-1.5 text-xs text-[var(--color-danger)]">
                <span>{quoteError}</span>
                <button
                  type="button"
                  onClick={onRetryQuote}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-surface)] px-3 font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
                >
                  <ArrowClockwise size={14} aria-hidden="true" />
                  <span>Coba Lagi</span>
                </button>
              </div>
            ) : quote ? (
              <div className="space-y-0.5 text-xs text-[var(--color-text-secondary)]">
                <p className="tabular-nums">
                  {quote.label} ({quote.totalWeightGrams}g, hitung{' '}
                  {quote.billableKg} kg)
                </p>
                {quote.estimatedNote && <p>{quote.estimatedNote}</p>}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3">
          <dt className="text-base font-bold text-[var(--color-text-primary)]">
            Total Pembayaran
          </dt>
          <dd className="text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
            {isLoadingQuote ? (
              <span className="text-sm font-semibold text-[var(--color-text-secondary)]">
                Menghitung...
              </span>
            ) : grandTotal !== null ? (
              formatRupiah(grandTotal)
            ) : (
              <span className="text-sm font-semibold text-[var(--color-text-secondary)]">
                Menunggu ongkir
              </span>
            )}
          </dd>
        </div>
      </dl>
    </aside>
  );
}
