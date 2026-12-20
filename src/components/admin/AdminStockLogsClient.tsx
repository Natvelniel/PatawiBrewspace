'use client';

import { ArrowClockwise } from '@phosphor-icons/react';
import Link from 'next/link';
import { useState } from 'react';
import {
  extractApiErrorMessage,
  STOCK_REASON_LABELS,
} from '@/components/admin/admin-labels';
import { formatGrams, formatOrderDateTime } from '@/lib/format';
import {
  STOCK_ADJUST_REASONS,
  type StockAdjustReason,
  type StockMovementDto,
} from '@/lib/types/domain';

export interface AdminStockLogsClientProps {
  initialItems: StockMovementDto[];
  initialNextCursor: string | null;
  initialError?: string | null;
}

export function AdminStockLogsClient({
  initialItems,
  initialNextCursor,
  initialError = null,
}: AdminStockLogsClientProps) {
  const [items, setItems] = useState<StockMovementDto[]>(initialItems);
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialNextCursor,
  );
  const [reasonFilter, setReasonFilter] = useState<StockAdjustReason | 'all'>(
    'all',
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const fetchMovements = async (nextReason: StockAdjustReason | 'all') => {
    setIsLoading(true);
    setReasonFilter(nextReason);
    setErrorMessage(null);

    try {
      const qs = new URLSearchParams({ limit: '25' });
      if (nextReason !== 'all') qs.set('reason', nextReason);

      const response = await fetch(`/api/admin/stock-movements?${qs.toString()}`, {
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => ({}))) as {
        items?: StockMovementDto[];
        nextCursor?: string | null;
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.items)) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memuat buku besar stok.'),
        );
      }
      setItems(payload.items);
      setNextCursor(payload.nextCursor ?? null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat buku besar stok.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (!nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    setErrorMessage(null);

    try {
      const qs = new URLSearchParams({
        limit: '25',
        cursor: nextCursor,
      });
      if (reasonFilter !== 'all') qs.set('reason', reasonFilter);

      const response = await fetch(`/api/admin/stock-movements?${qs.toString()}`, {
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => ({}))) as {
        items?: StockMovementDto[];
        nextCursor?: string | null;
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.items)) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memuat mutasi berikutnya.'),
        );
      }
      const seen = new Set(items.map((item) => item.id));
      const merged = [...items];
      for (const row of payload.items) {
        if (!seen.has(row.id)) merged.push(row);
      }
      setItems(merged);
      setNextCursor(payload.nextCursor ?? null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat mutasi berikutnya.',
      );
    } finally {
      setIsLoadingMore(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-strong)] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-text-accent)]">
            Audit Inventaris
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-[28px]">
            Buku Besar Stok
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Riwayat audit setiap pengurangan checkout, restock otomatis, dan
            penyesuaian stok manual admin.
          </p>
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={() => void fetchMovements(reasonFilter)}
          className="ptw-btn-surface inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)]"
        >
          <ArrowClockwise size={16} aria-hidden="true" />
          <span>Muat Ulang</span>
        </button>
      </div>

      <section
        aria-label="Filter alasan mutasi stok"
        className="ptw-admin-panel flex flex-wrap items-end gap-3 rounded-[var(--ptw-radius-lg)] p-4"
      >
        <div className="min-w-0 flex-1 space-y-1 sm:max-w-xs">
          <label
            htmlFor="stock-reason-filter"
            className="block text-xs font-semibold text-[var(--color-text-primary)]"
          >
            Filter Alasan Mutasi
          </label>
          <select
            id="stock-reason-filter"
            value={reasonFilter}
            onChange={(e) =>
              void fetchMovements(e.target.value as StockAdjustReason | 'all')
            }
            className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
          >
            <option value="all">Semua Alasan</option>
            {STOCK_ADJUST_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {STOCK_REASON_LABELS[reason]}
              </option>
            ))}
          </select>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-4 text-sm text-[var(--color-danger)]"
        >
          <p className="font-semibold">{errorMessage}</p>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void fetchMovements(reasonFilter)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-canvas)]"
          >
            <ArrowClockwise size={14} aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {isLoading ? (
        <div role="status" aria-label="Memuat buku besar stok" className="space-y-3">
          <span className="sr-only">Memuat buku besar stok...</span>
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-20 motion-safe:animate-pulse rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)]"
            />
          ))}
        </div>
      ) : items.length === 0 && !errorMessage ? (
        <section className="rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-8 text-center">
          <h2 className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]">
            Belum ada catatan mutasi stok
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--color-text-secondary)]">
            {reasonFilter !== 'all'
              ? 'Tidak ada mutasi dengan alasan tersebut. Pilih Semua Alasan untuk melihat seluruh riwayat.'
              : 'Mutasi stok tercatat otomatis saat penyesuaian stok manual atau transaksi pesanan.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {reasonFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => void fetchMovements('all')}
                className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-white"
              >
                Tampilkan Semua Alasan
              </button>
            ) : (
              <Link
                href="/admin/products"
                className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-white"
              >
                Kelola Produk & Stok
              </Link>
            )}
          </div>
        </section>
      ) : (
        <>
          <div className="space-y-3 lg:hidden">
            {items.map((item) => (
              <article
                key={item.id}
                className={`ptw-admin-card space-y-2 rounded-[var(--ptw-radius-lg)] border-l-[4px] p-4 text-sm ${
                  item.delta > 0
                    ? 'border-l-[var(--color-success)]'
                    : 'border-l-[var(--color-danger)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[var(--color-text-primary)]">
                    {item.productName ?? 'Varian'}{' '}
                    {item.sizeGrams ? formatGrams(item.sizeGrams) : ''}
                  </p>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2 py-0.5 text-xs font-bold tabular-nums ${
                        item.delta > 0
                          ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
                          : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                      }`}
                    >
                      {item.delta > 0 ? `+${item.delta}` : item.delta}
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-[var(--color-text-primary)]">
                      Saldo: {item.balanceAfter}
                    </span>
                  </div>
                </div>
                <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                  {formatOrderDateTime(item.createdAt)} WIB | SKU:{' '}
                  {item.sku ?? item.variantId}
                </p>
                <p className="text-xs text-[var(--color-text-primary)]">
                  <strong>{STOCK_REASON_LABELS[item.reason]}</strong>
                  {item.note ? `: ${item.note}` : ''}
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Aktor: {item.actorEmail || 'Sistem'}
                  {item.orderId ? ` | Pesanan: ${item.orderId}` : ''}
                </p>
              </article>
            ))}
          </div>

          <div className="ptw-admin-card hidden overflow-x-auto rounded-[var(--ptw-radius-lg)] lg:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[var(--color-border-strong)] bg-[#F2EAE0] text-xs font-bold uppercase tracking-[0.04em] text-[var(--color-text-secondary)]">
                <tr>
                  <th className="px-4 py-3.5">Waktu (WIB)</th>
                  <th className="px-4 py-3.5">Produk &amp; SKU</th>
                  <th className="px-4 py-3.5">Delta</th>
                  <th className="px-4 py-3.5">Saldo Akhir</th>
                  <th className="px-4 py-3.5">Alasan &amp; Catatan</th>
                  <th className="px-4 py-3.5">Aktor</th>
                  <th className="px-4 py-3.5">Pesanan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="align-top transition-colors odd:bg-white even:bg-[var(--color-bg-soft)]/55 hover:bg-[#F5ECE0]"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-[var(--color-text-secondary)]">
                      {formatOrderDateTime(item.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        {item.productName ?? 'Varian'}{' '}
                        {item.sizeGrams ? formatGrams(item.sizeGrams) : ''}
                      </p>
                      <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                        {item.sku ?? item.variantId}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2 py-0.5 text-xs font-bold tabular-nums ${
                          item.delta > 0
                            ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
                            : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                        }`}
                      >
                        {item.delta > 0 ? `+${item.delta}` : item.delta}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-bold tabular-nums text-[var(--color-text-primary)]">
                      {item.balanceAfter}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {STOCK_REASON_LABELS[item.reason]}
                      </p>
                      {item.note && (
                        <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                          {item.note}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--color-text-secondary)]">
                      {item.actorEmail || 'Sistem'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums">
                      {item.orderId ? (
                        <Link
                          href={`/orders/${encodeURIComponent(item.orderId)}`}
                          className="font-semibold text-[var(--color-text-accent)] underline underline-offset-4 hover:text-[var(--color-text-primary)]"
                        >
                          {item.orderId}
                        </Link>
                      ) : (
                        <span className="text-[var(--color-text-secondary)]">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {nextCursor && (
            <div className="pt-2 text-center">
              <button
                type="button"
                disabled={isLoadingMore}
                aria-busy={isLoadingMore}
                onClick={() => void handleLoadMore()}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/50 bg-[var(--color-bg-surface)] px-5 py-2 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
              >
                {isLoadingMore ? 'Memuat...' : 'Muat Lebih Banyak'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
