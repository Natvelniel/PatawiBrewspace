'use client';

import {
  ArrowClockwise,
  MagnifyingGlass,
  Note,
  Truck,
  User,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import {
  extractApiErrorMessage,
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_BADGES,
  SHIPPING_METHOD_LABELS,
} from '@/components/admin/admin-labels';
import { OrderTransitionModal } from '@/components/admin/OrderTransitionModal';
import { formatGrams, formatOrderDateTime, formatRupiah } from '@/lib/format';
import {
  ALLOWED_TRANSITIONS,
  ORDER_STATUSES,
  type OrderDetail,
  type OrderStatus,
} from '@/lib/types/domain';

export interface OrdersTableProps {
  initialOrders: OrderDetail[];
  initialNextCursor: string | null;
  initialStatusFilter?: OrderStatus | 'all';
  initialQuery?: string;
  initialFrom?: string;
  initialTo?: string;
  initialError?: string | null;
}

interface OrdersClientState {
  baseOrders: OrderDetail[];
  baseCursor: string | null;
  baseStatus: OrderStatus | 'all';
  baseQuery: string;
  baseFrom: string;
  baseTo: string;
  baseError: string | null;
  orders: OrderDetail[];
  nextCursor: string | null;
  statusFilter: OrderStatus | 'all';
  query: string;
  from: string;
  to: string;
  errorMessage: string | null;
}

function getTransitionButtonStyle(nextStatus: OrderStatus): string {
  if (nextStatus === 'Dibatalkan' || nextStatus === 'Kedaluwarsa') {
    return 'bg-[var(--color-danger)] text-[var(--ptw-ivory-50)] border border-[var(--color-danger)] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_6px_-2px_rgba(185,28,28,0.45)] hover:opacity-95';
  }
  if (nextStatus === 'Selesai') {
    return 'bg-[var(--color-success)] text-[var(--ptw-ivory-50)] border border-[var(--color-success)] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_6px_-2px_rgba(30,111,80,0.45)] hover:opacity-95';
  }
  if (nextStatus === 'Dikirim' || nextStatus === 'Siap Diambil') {
    return 'ptw-btn-terracotta';
  }
  return 'ptw-btn-espresso';
}

function buildOrdersQueryString(params: {
  status: OrderStatus | 'all';
  q: string;
  from: string;
  to: string;
  cursor?: string | null;
}): string {
  const search = new URLSearchParams();
  if (params.status !== 'all') search.set('status', params.status);
  if (params.q.trim()) search.set('q', params.q.trim());
  if (params.from.trim()) search.set('from', params.from.trim());
  if (params.to.trim()) search.set('to', params.to.trim());
  if (params.cursor) search.set('cursor', params.cursor);
  search.set('limit', '20');
  return search.toString();
}

export function OrdersTable({
  initialOrders,
  initialNextCursor,
  initialStatusFilter = 'all',
  initialQuery = '',
  initialFrom = '',
  initialTo = '',
  initialError = null,
}: OrdersTableProps) {
  const [clientState, setClientState] = useState<OrdersClientState | null>(
    null,
  );
  const [searchDraft, setSearchDraft] = useState(initialQuery);
  const [fromDraft, setFromDraft] = useState(initialFrom);
  const [toDraft, setToDraft] = useState(initialTo);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [modalTarget, setModalTarget] = useState<{
    order: OrderDetail;
    targetStatus: OrderStatus;
    triggerElement: HTMLElement | null;
  } | null>(null);

  const activeState =
    clientState &&
    clientState.baseOrders === initialOrders &&
    clientState.baseCursor === initialNextCursor &&
    clientState.baseStatus === initialStatusFilter &&
    clientState.baseQuery === initialQuery &&
    clientState.baseFrom === initialFrom &&
    clientState.baseTo === initialTo &&
    clientState.baseError === initialError
      ? clientState
      : null;

  const orders = activeState ? activeState.orders : initialOrders;
  const nextCursor = activeState ? activeState.nextCursor : initialNextCursor;
  const statusFilter = activeState
    ? activeState.statusFilter
    : initialStatusFilter;
  const appliedQuery = activeState ? activeState.query : initialQuery;
  const appliedFrom = activeState ? activeState.from : initialFrom;
  const appliedTo = activeState ? activeState.to : initialTo;
  const errorMessage = activeState ? activeState.errorMessage : initialError;

  const setOrdersState = (patch: Partial<OrdersClientState>) => {
    setClientState({
      baseOrders: initialOrders,
      baseCursor: initialNextCursor,
      baseStatus: initialStatusFilter,
      baseQuery: initialQuery,
      baseFrom: initialFrom,
      baseTo: initialTo,
      baseError: initialError,
      orders,
      nextCursor,
      statusFilter,
      query: appliedQuery,
      from: appliedFrom,
      to: appliedTo,
      errorMessage,
      ...patch,
    });
  };

  const fetchSeqRef = useRef(0);
  const fetchAbortRef = useRef<AbortController | null>(null);

  const fetchOrders = async (params: {
    status: OrderStatus | 'all';
    q: string;
    from: string;
    to: string;
  }) => {
    if (params.from && params.to && params.from > params.to) {
      setOrdersState({
        errorMessage:
          'Rentang tanggal tidak valid: tanggal mulai tidak boleh melebihi tanggal akhir.',
      });
      return;
    }

    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;
    const seq = ++fetchSeqRef.current;

    setIsLoading(true);
    setOrdersState({
      statusFilter: params.status,
      query: params.q,
      from: params.from,
      to: params.to,
      errorMessage: null,
    });

    try {
      const qs = buildOrdersQueryString(params);
      const response = await fetch(`/api/admin/orders?${qs}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => ({}))) as {
        items?: OrderDetail[];
        nextCursor?: string | null;
        error?: string;
      };
      if (seq !== fetchSeqRef.current) return;
      if (!response.ok || !Array.isArray(payload.items)) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memuat daftar pesanan.'),
        );
      }
      setOrdersState({
        orders: payload.items,
        nextCursor: payload.nextCursor ?? null,
        statusFilter: params.status,
        query: params.q,
        from: params.from,
        to: params.to,
        errorMessage: null,
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError' || seq !== fetchSeqRef.current) {
        return;
      }
      setOrdersState({
        statusFilter: params.status,
        query: params.q,
        from: params.from,
        to: params.to,
        errorMessage:
          err instanceof Error ? err.message : 'Gagal memuat daftar pesanan.',
      });
    } finally {
      if (seq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleLoadMore = async () => {
    if (!nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    setOrdersState({ errorMessage: null });

    try {
      const qs = buildOrdersQueryString({
        status: statusFilter,
        q: appliedQuery,
        from: appliedFrom,
        to: appliedTo,
        cursor: nextCursor,
      });
      const response = await fetch(`/api/admin/orders?${qs}`, {
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => ({}))) as {
        items?: OrderDetail[];
        nextCursor?: string | null;
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.items)) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memuat pesanan berikutnya.'),
        );
      }

      const seen = new Set(orders.map((o) => o.id));
      const merged = [...orders];
      for (const item of payload.items) {
        if (!seen.has(item.id)) {
          merged.push(item);
        }
      }
      setOrdersState({
        orders: merged,
        nextCursor: payload.nextCursor ?? null,
        errorMessage: null,
      });
    } catch (err) {
      setOrdersState({
        errorMessage:
          err instanceof Error
            ? err.message
            : 'Gagal memuat pesanan berikutnya.',
      });
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleFilterSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void fetchOrders({
      status: statusFilter,
      q: searchDraft,
      from: fromDraft,
      to: toDraft,
    });
  };

  const handleResetFilters = () => {
    setSearchDraft('');
    setFromDraft('');
    setToDraft('');
    void fetchOrders({
      status: 'all',
      q: '',
      from: '',
      to: '',
    });
  };

  const handleOrderUpdated = (updated: OrderDetail) => {
    const nextOrders =
      statusFilter !== 'all' && updated.status !== statusFilter
        ? orders.filter((item) => item.id !== updated.id)
        : orders.map((item) => (item.id === updated.id ? updated : item));
    setOrdersState({ orders: nextOrders });
  };

  const hasActiveFilters =
    statusFilter !== 'all' ||
    appliedQuery.trim() !== '' ||
    appliedFrom !== '' ||
    appliedTo !== '';

  return (
    <div className="space-y-5">
      <section
        aria-label="Filter dan pencarian pesanan"
        className="ptw-admin-panel space-y-4 rounded-[var(--ptw-radius-lg)] p-4 sm:p-5"
      >
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter status pesanan">
          <button
            type="button"
            aria-pressed={statusFilter === 'all'}
            onClick={() =>
              void fetchOrders({
                status: 'all',
                q: searchDraft,
                from: fromDraft,
                to: toDraft,
              })
            }
            className={`ptw-btn-press inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] px-3.5 text-xs font-semibold transition-[background-color,color,border-color] duration-150 ${
              statusFilter === 'all'
                ? 'ptw-btn-espresso'
                : 'ptw-btn-surface text-[var(--color-text-primary)]'
            }`}
          >
            Semua
          </button>
          {ORDER_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() =>
                void fetchOrders({
                  status,
                  q: searchDraft,
                  from: fromDraft,
                  to: toDraft,
                })
              }
              className={`ptw-btn-press inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] px-3.5 text-xs font-semibold transition-[background-color,color,border-color] duration-150 ${
                statusFilter === status
                  ? 'ptw-btn-espresso'
                  : 'ptw-btn-surface text-[var(--color-text-primary)]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <form
          onSubmit={handleFilterSubmit}
          className="grid grid-cols-1 gap-3 border-t border-[var(--color-border-strong)]/70 pt-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_auto]"
        >
          <div className="space-y-1">
            <label
              htmlFor="orders-search-q"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Cari ID Pesanan, Nama, atau WhatsApp
            </label>
            <div className="relative">
              <MagnifyingGlass
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)]"
              />
              <input
                id="orders-search-q"
                type="search"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="PTW-... / nama pembeli / 628..."
                className="ptw-admin-input min-h-[44px] w-full rounded-[var(--ptw-radius-md)] py-2 pl-9 pr-3 text-sm text-[var(--color-text-primary)]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="orders-date-from"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Dari Tanggal
            </label>
            <input
              id="orders-date-from"
              type="date"
              value={fromDraft}
              onChange={(e) => setFromDraft(e.target.value)}
              className="ptw-admin-input min-h-[44px] w-full rounded-[var(--ptw-radius-md)] px-3 py-2 text-sm tabular-nums text-[var(--color-text-primary)]"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="orders-date-to"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Sampai Tanggal
            </label>
            <input
              id="orders-date-to"
              type="date"
              value={toDraft}
              onChange={(e) => setToDraft(e.target.value)}
              className="ptw-admin-input min-h-[44px] w-full rounded-[var(--ptw-radius-md)] px-3 py-2 text-sm tabular-nums text-[var(--color-text-primary)]"
            />
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <button
              type="submit"
              disabled={isLoading}
              className="ptw-btn-terracotta inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] px-5 py-2 text-sm font-semibold"
            >
              Terapkan
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="ptw-btn-surface inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] px-3.5 py-2 text-sm font-semibold text-[var(--color-text-primary)]"
              >
                Reset
              </button>
            )}
          </div>
        </form>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-4 text-sm text-[var(--color-danger)]"
        >
          <p className="font-semibold">{errorMessage}</p>
          <button
            type="button"
            onClick={() =>
              void fetchOrders({
                status: statusFilter,
                q: appliedQuery,
                from: appliedFrom,
                to: appliedTo,
              })
            }
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-canvas)]"
          >
            <ArrowClockwise size={14} aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {isLoading ? (
        <div
          role="status"
          aria-label="Memuat daftar pesanan"
          className="space-y-3"
        >
          <span className="sr-only">Memuat daftar pesanan...</span>
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-32 motion-safe:animate-pulse rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)]"
            />
          ))}
        </div>
      ) : orders.length === 0 && !errorMessage ? (
        <section className="rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-8 text-center">
          <h2 className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]">
            {statusFilter !== 'all'
              ? `Belum ada pesanan berstatus ${statusFilter}`
              : 'Belum ada pesanan yang cocok'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--color-text-secondary)]">
            {hasActiveFilters
              ? 'Coba ubah kata kunci, rentang tanggal, atau kembali ke tab Semua pesanan.'
              : 'Pesanan yang masuk dari storefront atau QR Menu akan tampil di sini.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-white"
              >
                Reset Filter
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  void fetchOrders({ status: 'all', q: '', from: '', to: '' })
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
              >
                <ArrowClockwise size={16} aria-hidden="true" />
                <span>Muat Ulang</span>
              </button>
            )}
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const paymentBadge = PAYMENT_STATUS_BADGES[order.paymentStatus];
            const allowedTransitions = ALLOWED_TRANSITIONS[order.status];

            return (
              <article
                key={order.id}
                className="ptw-admin-card ptw-admin-card-interactive overflow-hidden rounded-[var(--ptw-radius-lg)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/orders/${encodeURIComponent(order.id)}`}
                        className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-oat)] px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-[var(--color-text-primary)] ring-1 ring-inset ring-[var(--color-border-strong)] transition-colors hover:text-[var(--color-text-accent)]"
                      >
                        {order.id}
                      </Link>
                      <span
                        className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2.5 py-1 text-xs font-semibold ${ORDER_STATUS_TONES[order.status]}`}
                      >
                        {order.status}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2.5 py-1 text-xs font-bold ${paymentBadge.className}`}
                      >
                        {paymentBadge.label}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2.5 py-1 text-xs font-bold ${
                          order.isMemberPricing
                            ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-crema-300)]'
                            : 'bg-[var(--color-bg-soft)] text-[var(--color-text-secondary)] ring-1 ring-inset ring-[var(--color-border-strong)]'
                        }`}
                      >
                        {order.isMemberPricing ? 'MEMBER' : 'REGULAR'}
                      </span>
                    </div>
                    <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                      {formatOrderDateTime(order.createdAt)} WIB
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-xs font-medium text-[var(--color-text-secondary)]">
                      Total Pesanan
                    </p>
                    <p className="text-xl font-bold tabular-nums tracking-tight text-[var(--color-text-primary)]">
                      {formatRupiah(order.grandTotal)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 px-5 py-4 text-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <User
                        size={16}
                        weight="bold"
                        aria-hidden="true"
                        className="mt-0.5 shrink-0 text-[var(--color-text-accent)]"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--color-text-primary)]">
                          {order.customerName}{' '}
                          <span className="font-normal tabular-nums text-[var(--color-text-secondary)]">
                            ({order.customerWa})
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Truck
                        size={16}
                        weight="bold"
                        aria-hidden="true"
                        className="mt-0.5 shrink-0 text-[var(--color-text-secondary)]"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-medium text-[var(--color-text-primary)]">
                          {SHIPPING_METHOD_LABELS[order.shippingMethod]}
                          {order.shippingAreaCode
                            ? ` (${order.shippingAreaCode})`
                            : ''}
                          {order.shippingAddress
                            ? ` | ${order.shippingAddress}`
                            : ''}
                        </p>
                        {(order.courierName || order.trackingNumber) && (
                          <p className="text-xs font-semibold tabular-nums text-[var(--color-text-accent)]">
                            Kurir:{' '}
                            {[order.courierName, order.trackingNumber]
                              .filter(Boolean)
                              .join(' | Resi: ')}
                          </p>
                        )}
                      </div>
                    </div>

                    {order.note && (
                      <div className="flex items-start gap-2.5 rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-soft)] px-3 py-2 text-xs text-[var(--color-text-secondary)] ring-1 ring-inset ring-[var(--color-border)]">
                        <Note size={14} weight="bold" aria-hidden="true" className="mt-0.5 shrink-0" />
                        <span>Catatan: {order.note}</span>
                      </div>
                    )}
                    {order.cancelReason && (
                      <p className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--color-danger)] ring-1 ring-inset ring-[var(--color-danger)]/25">
                        Alasan batal: {order.cancelReason}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 border-t border-[var(--color-border)] pt-3 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                    <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
                      Item Pesanan ({order.items.length})
                    </p>
                    <ul className="divide-y divide-[var(--color-border)]/80 text-xs text-[var(--color-text-primary)]">
                      {order.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex flex-wrap justify-between gap-2 py-1.5 tabular-nums first:pt-0 last:pb-0"
                        >
                          <span>
                            <strong className="font-semibold">
                              {item.productNameSnapshot}
                            </strong>{' '}
                            {formatGrams(item.sizeGramsSnapshot)} (
                            {item.grindProfile}) ×{item.qty}
                          </span>
                          <span className="font-bold">
                            {formatRupiah(item.lineTotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] bg-[var(--color-bg-soft)]/55 px-5 py-3">
                  <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                    {allowedTransitions.length > 0
                      ? 'Aksi status yang diizinkan:'
                      : 'Status akhir pesanan (tidak ada transisi lanjutan).'}
                  </span>

                  {allowedTransitions.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {allowedTransitions.map((nextStatus) => (
                        <button
                          key={nextStatus}
                          type="button"
                          aria-label={`${nextStatus} untuk ${order.id}`}
                          onClick={(event) =>
                            setModalTarget({
                              order,
                              targetStatus: nextStatus,
                              triggerElement: event.currentTarget,
                            })
                          }
                          className={`ptw-btn-press inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] px-4 py-2 text-xs font-semibold transition-[background-color,opacity,border-color] duration-150 ${getTransitionButtonStyle(nextStatus)}`}
                        >
                          {nextStatus}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {nextCursor && (
            <div className="pt-2 text-center">
              <button
                type="button"
                disabled={isLoadingMore}
                aria-busy={isLoadingMore}
                onClick={handleLoadMore}
                className="ptw-btn-surface inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] px-6 py-2 text-sm font-semibold text-[var(--color-text-primary)]"
              >
                {isLoadingMore ? 'Memuat...' : 'Muat Lebih Banyak'}
              </button>
            </div>
          )}
        </div>
      )}

      <OrderTransitionModal
        order={modalTarget?.order ?? null}
        targetStatus={modalTarget?.targetStatus ?? null}
        triggerElement={modalTarget?.triggerElement ?? null}
        onClose={() => setModalTarget(null)}
        onUpdated={handleOrderUpdated}
      />
    </div>
  );
}
