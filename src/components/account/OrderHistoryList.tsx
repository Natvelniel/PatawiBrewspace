'use client';

import { ArrowClockwise, Receipt } from '@phosphor-icons/react';
import Link from 'next/link';
import { useState } from 'react';
import { formatGrams, formatOrderDateTime, formatRupiah } from '@/lib/format';
import type { OrderDetail } from '@/lib/types/domain';

export interface OrderHistoryListProps {
  initialOrders: OrderDetail[];
  initialNextCursor: string | null;
  initialError?: string | null;
}

interface OrderListClientState {
  baseOrders: OrderDetail[];
  baseCursor: string | null;
  baseError: string | null;
  orders: OrderDetail[];
  nextCursor: string | null;
  errorMessage: string | null;
}

export function OrderHistoryList({
  initialOrders,
  initialNextCursor,
  initialError = null,
}: OrderHistoryListProps) {
  const [clientState, setClientState] = useState<OrderListClientState | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(false);

  const activeState =
    clientState &&
    clientState.baseOrders === initialOrders &&
    clientState.baseCursor === initialNextCursor &&
    clientState.baseError === initialError
      ? clientState
      : null;

  const orders = activeState ? activeState.orders : initialOrders;
  const nextCursor = activeState ? activeState.nextCursor : initialNextCursor;
  const errorMessage = activeState ? activeState.errorMessage : initialError;

  const updateListState = (
    nextOrders: OrderDetail[],
    cursor: string | null,
    error: string | null,
  ) => {
    setClientState({
      baseOrders: initialOrders,
      baseCursor: initialNextCursor,
      baseError: initialError,
      orders: nextOrders,
      nextCursor: cursor,
      errorMessage: error,
    });
  };

  const handleRetryInitial = async () => {
    if (isLoading) return;
    setIsLoading(true);
    updateListState(orders, nextCursor, null);

    try {
      const response = await fetch('/api/me/orders?limit=10', {
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => ({}))) as {
        items?: OrderDetail[];
        nextCursor?: string | null;
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.items)) {
        throw new Error(payload.error ?? 'Gagal memuat riwayat pesanan.');
      }
      updateListState(payload.items, payload.nextCursor ?? null, null);
    } catch (err) {
      updateListState(
        orders,
        nextCursor,
        err instanceof Error ? err.message : 'Gagal memuat riwayat pesanan.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (!nextCursor || isLoading) return;
    setIsLoading(true);
    updateListState(orders, nextCursor, null);

    try {
      const response = await fetch(
        `/api/me/orders?cursor=${encodeURIComponent(nextCursor)}&limit=10`,
        { cache: 'no-store' },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        items?: OrderDetail[];
        nextCursor?: string | null;
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.items)) {
        throw new Error(payload.error ?? 'Gagal memuat pesanan berikutnya.');
      }
      const seen = new Set(orders.map((o) => o.id));
      const merged = [...orders];
      for (const item of payload.items) {
        if (!seen.has(item.id)) {
          merged.push(item);
        }
      }
      updateListState(merged, payload.nextCursor ?? null, null);
    } catch (err) {
      updateListState(
        orders,
        nextCursor,
        err instanceof Error ? err.message : 'Gagal memuat pesanan berikutnya.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section
      id="orders"
      aria-labelledby="orders-history-heading"
      className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
        <div className="flex items-center gap-2">
          <Receipt
            size={20}
            weight="bold"
            aria-hidden="true"
            className="text-[var(--color-text-accent)]"
          />
          <h2
            id="orders-history-heading"
            className="font-display text-xl font-bold text-[var(--color-text-primary)]"
          >
            Riwayat Pesanan
          </h2>
        </div>

        <Link
          href="/orders/lookup"
          className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] px-2 text-xs font-semibold text-[var(--color-text-accent)] underline underline-offset-4 hover:text-[var(--color-text-primary)]"
        >
          Lacak Pesanan Tamu
        </Link>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-3.5 text-sm text-[var(--color-danger)]"
        >
          <p className="font-medium">{errorMessage}</p>
          <button
            type="button"
            disabled={isLoading}
            onClick={orders.length === 0 ? handleRetryInitial : handleLoadMore}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-canvas)]"
          >
            <ArrowClockwise size={14} aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {!errorMessage && orders.length === 0 ? (
        <div className="py-6 text-center">
          <p className="font-display text-lg font-bold text-[var(--color-text-primary)]">
            Belum ada riwayat pesanan di akun ini
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Pesanan yang dibuat saat Anda masuk akan tersinkronisasi di sini
            lintas perangkat.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
            >
              Jelajahi Katalog
            </Link>
          </div>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {orders.map((order) => {
              const firstItem = order.items[0];
              const extraItemsCount = Math.max(0, order.items.length - 1);
              const statusTone =
                order.status === 'Selesai' || order.status === 'Siap Diambil'
                  ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
                  : order.status === 'Dibatalkan'
                    ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                    : order.status === 'Kedaluwarsa' ||
                        order.status === 'Menunggu Pembayaran'
                      ? 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]'
                      : 'bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] border border-[var(--color-border)]';

              return (
                <li
                  key={order.id}
                  className="flex flex-col gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)]/45 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold tabular-nums text-[var(--color-text-primary)]">
                        {order.id}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2 py-0.5 text-xs font-semibold ${statusTone}`}
                      >
                        {order.status}
                      </span>
                      {order.isMemberPricing && (
                        <span className="inline-flex items-center rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-anchor)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-accent)]">
                          Member
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {formatOrderDateTime(order.createdAt)} WIB
                    </p>

                    {firstItem && (
                      <p className="text-sm text-[var(--color-text-primary)]">
                        {firstItem.productNameSnapshot}{' '}
                        {formatGrams(firstItem.sizeGramsSnapshot)} x
                        {firstItem.qty}
                        {extraItemsCount > 0
                          ? ` (+${extraItemsCount} item lainnya)`
                          : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <p className="text-base font-bold tabular-nums text-[var(--color-text-primary)]">
                      {formatRupiah(order.grandTotal)}
                    </p>
                    <Link
                      href={`/orders/${encodeURIComponent(order.id)}`}
                      aria-label={`Lihat Detail ${order.id}`}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
                    >
                      Lihat Detail
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>

          {nextCursor && (
            <div className="pt-2 text-center">
              <button
                type="button"
                disabled={isLoading}
                aria-busy={isLoading}
                onClick={handleLoadMore}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/50 bg-[var(--color-bg-surface)] px-5 py-2 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
              >
                {isLoading ? 'Memuat...' : 'Muat Lebih Banyak'}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
