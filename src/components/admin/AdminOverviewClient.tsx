'use client';

import {
  ArrowClockwise,
  CoffeeBean,
  CurrencyCircleDollar,
  Package,
  Receipt,
  UsersThree,
  Warning,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { useState } from 'react';
import { extractApiErrorMessage } from '@/components/admin/admin-labels';
import { AdminSkeleton } from '@/components/admin/AdminSkeleton';
import {
  StockAdjustModal,
  type StockAdjustTarget,
} from '@/components/admin/StockAdjustModal';
import { StoreTogglePanel } from '@/components/admin/StoreTogglePanel';
import { formatGrams, formatRupiah } from '@/lib/format';
import type {
  AdminOverviewDto,
  AdminReportsResponse,
  ProductVariantDto,
  StoreStatusDto,
} from '@/lib/types/domain';

export interface AdminOverviewClientProps {
  initialOverview: AdminOverviewDto | null;
  initialReports?: AdminReportsResponse | null;
  initialError?: string | null;
}

function formatCompactRupiah(amount: number): string {
  if (amount <= 0) return '0';
  if (amount >= 1_000_000) {
    const jt = amount / 1_000_000;
    return `${jt % 1 === 0 ? jt.toFixed(0) : jt.toFixed(1)}jt`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}rb`;
  }
  return String(Math.round(amount));
}

export function AdminOverviewClient({
  initialOverview,
  initialReports = null,
  initialError = null,
}: AdminOverviewClientProps) {
  const [overview, setOverview] = useState<AdminOverviewDto | null>(
    initialOverview,
  );
  const [reports, setReports] = useState<AdminReportsResponse | null>(
    initialReports,
  );
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [stockTarget, setStockTarget] = useState<{
    target: StockAdjustTarget;
    triggerElement: HTMLElement | null;
  } | null>(null);

  const refreshOverview = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setErrorMessage(null);

    try {
      const overviewRes = await fetch('/api/admin/overview', {
        cache: 'no-store',
      });
      const payload = (await overviewRes.json().catch(() => ({}))) as
        | AdminOverviewDto
        | { error?: string };
      if (!overviewRes.ok || !('storeStatus' in payload)) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memuat ringkasan operasional.'),
        );
      }
      setOverview(payload);
      setRefreshVersion((prev) => prev + 1);

      // Refresh optional 7-day report independently so a report failure never blocks overview/store status.
      try {
        const reportsRes = await fetch('/api/admin/reports', {
          cache: 'no-store',
        });
        if (reportsRes && reportsRes.ok) {
          const repPayload = (await reportsRes.json().catch(() => null)) as
            | AdminReportsResponse
            | null;
          if (repPayload && 'weeklyRevenue' in repPayload) {
            setReports(repPayload);
          }
        }
      } catch {
        // Keep last known report snapshot on transient failure.
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat ringkasan operasional.',
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleStoreStatusUpdated = (nextStatus: StoreStatusDto) => {
    setOverview((prev) =>
      prev ? { ...prev, storeStatus: nextStatus } : prev,
    );
  };

  const handleStockAdjusted = (result: { variant: ProductVariantDto }) => {
    setOverview((prev) => {
      if (!prev) return prev;
      const updatedLowStock = prev.lowStockVariants
        .map((item) =>
          item.id === result.variant.id
            ? { ...item, stock: result.variant.stock }
            : item,
        )
        .filter((item) => item.stock <= 5);
      return { ...prev, lowStockVariants: updatedLowStock };
    });
    void refreshOverview();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-[28px]">
            Ringkasan Operasional
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Status toko, antrean pesanan aktif, pengajuan member, dan stok yang
            perlu restock.
          </p>
        </div>

        <button
          type="button"
          disabled={isRefreshing}
          aria-busy={isRefreshing}
          onClick={() => void refreshOverview()}
          className="ptw-btn-surface ptw-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)]"
        >
          <ArrowClockwise
            size={16}
            aria-hidden="true"
            className={isRefreshing ? 'motion-safe:animate-spin' : undefined}
          />
          <span>{isRefreshing ? 'Memuat...' : 'Muat Ulang'}</span>
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/35 bg-[var(--color-danger-bg)] p-4 text-sm text-[var(--color-danger)]"
        >
          <p className="font-semibold">{errorMessage}</p>
          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => void refreshOverview()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-soft)]"
          >
            <ArrowClockwise size={14} aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {!overview && isRefreshing && (
        <AdminSkeleton variant="overview" label="Memuat ringkasan admin..." />
      )}

      {overview && (
        <>
          <StoreTogglePanel
            key={refreshVersion}
            initialStatus={overview.storeStatus}
            onUpdated={handleStoreStatusUpdated}
          />

          <section aria-label="Metrik operasional hari ini">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)]">
              <div className="ptw-admin-card grid grid-cols-1 divide-y divide-[rgba(38,22,15,0.13)] overflow-hidden rounded-[var(--ptw-radius-lg)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="flex flex-col justify-between gap-4 p-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[var(--color-text-secondary)]">
                      <span className="text-xs font-semibold">
                        Perlu Diproses
                      </span>
                      <Receipt
                        size={17}
                        weight="regular"
                        aria-hidden="true"
                        className={
                          overview.pendingOrdersCount > 0
                            ? 'text-[var(--color-text-accent)]'
                            : 'text-[var(--color-text-muted)]'
                        }
                      />
                    </div>
                    <p
                      className={`font-sans text-[30px] font-bold tabular-nums leading-none tracking-tight ${
                        overview.pendingOrdersCount > 0
                          ? 'text-[var(--color-text-accent)]'
                          : 'text-[var(--color-text-primary)]'
                      }`}
                    >
                      {overview.pendingOrdersCount}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Baru &amp; menunggu bayar
                    </p>
                  </div>
                  <Link
                    href="/admin/orders?status=Baru"
                    className={`inline-flex min-h-[36px] w-fit items-center text-xs font-semibold ${
                      overview.pendingOrdersCount > 0
                        ? 'ptw-btn-terracotta rounded-[var(--ptw-radius-md)] px-3'
                        : 'text-[var(--color-text-accent)] underline decoration-[var(--color-text-accent)]/40 underline-offset-4 hover:decoration-[var(--color-text-accent)]'
                    }`}
                  >
                    Cek Antrean Baru
                  </Link>
                </div>

                <div className="flex flex-col justify-between gap-4 p-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[var(--color-text-secondary)]">
                      <span className="text-xs font-semibold">
                        Pesanan Berjalan
                      </span>
                      <Package
                        size={17}
                        weight="regular"
                        aria-hidden="true"
                        className="text-[var(--color-text-muted)]"
                      />
                    </div>
                    <p className="font-sans text-[30px] font-bold tabular-nums leading-none tracking-tight text-[var(--color-text-primary)]">
                      {overview.processingOrdersCount}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Diproses, siap, atau dikirim
                    </p>
                  </div>
                  <Link
                    href="/admin/orders?status=Diproses"
                    className="inline-flex min-h-[36px] w-fit items-center text-xs font-semibold text-[var(--color-text-secondary)] underline decoration-[var(--color-border-strong)] underline-offset-4 hover:text-[var(--color-text-primary)] hover:decoration-[var(--color-text-primary)]"
                  >
                    Lihat Pesanan Berjalan
                  </Link>
                </div>

                <div className="flex flex-col justify-between gap-4 p-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[var(--color-text-secondary)]">
                      <span className="text-xs font-semibold">
                        Pengajuan Member
                      </span>
                      <UsersThree
                        size={17}
                        weight="regular"
                        aria-hidden="true"
                        className={
                          overview.pendingMembersCount > 0
                            ? 'text-[var(--color-warning)]'
                            : 'text-[var(--color-text-muted)]'
                        }
                      />
                    </div>
                    <p
                      className={`font-sans text-[30px] font-bold tabular-nums leading-none tracking-tight ${
                        overview.pendingMembersCount > 0
                          ? 'text-[var(--color-warning)]'
                          : 'text-[var(--color-text-primary)]'
                      }`}
                    >
                      {overview.pendingMembersCount}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Menunggu persetujuan B2B
                    </p>
                  </div>
                  <Link
                    href="/admin/members?memberStatus=pending"
                    className="inline-flex min-h-[36px] w-fit items-center text-xs font-semibold text-[var(--color-text-secondary)] underline decoration-[var(--color-border-strong)] underline-offset-4 hover:text-[var(--color-text-primary)] hover:decoration-[var(--color-text-primary)]"
                  >
                    Tinjau Member
                  </Link>
                </div>
              </div>

              <div className="ptw-admin-kpi-hero flex flex-col justify-between gap-4 rounded-[var(--ptw-radius-lg)] p-5 text-[var(--ptw-ivory-50)]">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--ptw-gold-200)]">
                      Omzet Lunas Hari Ini
                    </span>
                    <CurrencyCircleDollar
                      size={19}
                      weight="regular"
                      aria-hidden="true"
                      className="text-[var(--ptw-crema-300)]"
                    />
                  </div>
                  <p className="truncate font-sans text-[28px] font-bold tabular-nums leading-none tracking-tight text-[var(--ptw-ivory-50)]">
                    {formatRupiah(overview.todayPaidRevenue)}
                  </p>
                  <p className="text-xs tabular-nums text-[var(--ptw-sand-200)]">
                    <span>{overview.todayOrderCount} pesanan</span> hari ini
                    (WIB)
                  </p>
                </div>
                <Link
                  href="/admin/orders"
                  className="inline-flex min-h-[36px] w-fit items-center text-xs font-semibold text-[var(--ptw-crema-300)] underline decoration-[var(--ptw-crema-300)]/45 underline-offset-4 hover:text-[var(--ptw-ivory-50)]"
                >
                  Buka Semua Pesanan
                </Link>
              </div>
            </div>
          </section>

          <div
            className={`grid grid-cols-1 gap-5 lg:items-start ${
              reports ? 'lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]' : ''
            }`}
          >
            {reports && (() => {
              const maxDayRevenue = Math.max(
                0,
                ...reports.weeklyRevenue.map((d) => d.revenue),
              );
              const midDayRevenue =
                maxDayRevenue > 0 ? Math.round(maxDayRevenue / 2) : 0;
              return (
                <section
                  aria-labelledby="weekly-report-heading"
                  className="ptw-admin-card min-w-0 space-y-5 rounded-[var(--ptw-radius-lg)] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <h2
                        id="weekly-report-heading"
                        className="font-sans text-base font-bold tracking-tight text-[var(--color-text-primary)]"
                      >
                        Omzet Lunas 7 Hari Terakhir (WIB)
                      </h2>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        Pesanan lunas yang tidak dibatalkan atau kedaluwarsa.
                      </p>
                    </div>
                    <Link
                      href="/admin/orders"
                      className="inline-flex min-h-[36px] items-center text-xs font-semibold text-[var(--color-text-accent)] underline decoration-[var(--color-text-accent)]/40 underline-offset-4 hover:text-[var(--color-text-primary)]"
                    >
                      Lihat Pesanan
                    </Link>
                  </div>

                  <dl className="grid grid-cols-1 gap-4 border-y border-[var(--color-border)] py-3.5 sm:grid-cols-3 sm:divide-x sm:divide-[var(--color-border)]">
                    <div>
                      <dt className="text-xs text-[var(--color-text-muted)]">
                        Total Omzet Lunas
                      </dt>
                      <dd className="mt-1 font-sans text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                        {formatRupiah(reports.totalRevenue)}
                      </dd>
                    </div>
                    <div className="sm:pl-4">
                      <dt className="text-xs text-[var(--color-text-muted)]">
                        Rata-rata (AOV)
                      </dt>
                      <dd className="mt-1 font-sans text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                        {formatRupiah(reports.aov)}
                      </dd>
                    </div>
                    <div className="sm:pl-4">
                      <dt className="text-xs text-[var(--color-text-muted)]">
                        Selesai / Total
                      </dt>
                      <dd className="mt-1 font-sans text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                        {reports.completedOrdersCount} /{' '}
                        {reports.totalOrdersCount}
                      </dd>
                    </div>
                  </dl>

                  <div className="grid grid-cols-[auto_1fr] gap-x-3 pt-2">
                    {/* Y-axis labels pinned mathematically to 100%, 50%, 0% of the exact same h-44 plot box */}
                    <div
                      aria-hidden="true"
                      className="relative h-44 min-w-[3.25rem] text-right font-sans text-xs tabular-nums text-[var(--color-text-muted)]"
                    >
                      <span className="absolute right-0 top-0 -translate-y-1/2 leading-none">
                        {formatCompactRupiah(maxDayRevenue)}
                      </span>
                      <span className="absolute right-0 top-1/2 -translate-y-1/2 leading-none">
                        {formatCompactRupiah(midDayRevenue)}
                      </span>
                      <span className="absolute bottom-0 right-0 translate-y-1/2 leading-none">
                        0
                      </span>
                    </div>

                    {/* Shared plot box: gridlines and bars share identical bottom-0 baseline */}
                    <div className="relative h-44 w-full">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-[rgba(38,22,15,0.14)]"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[rgba(38,22,15,0.14)]"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 border-b border-[rgba(38,22,15,0.28)]"
                      />

                      <div className="absolute inset-0 z-10 grid grid-cols-7 items-end gap-2">
                        {reports.weeklyRevenue.map((day, idx) => {
                          const isToday = idx === reports.weeklyRevenue.length - 1;
                          const heightPct =
                            maxDayRevenue > 0 && day.revenue > 0
                              ? Math.max(
                                  4,
                                  Math.round((day.revenue / maxDayRevenue) * 100),
                                )
                              : 0;
                          return (
                            <div
                              key={day.dateKey}
                              className="group relative flex h-full flex-col items-center justify-end"
                              title={`${day.dayLabel}: ${formatRupiah(day.revenue)} (${day.ordersCount} pesanan)`}
                            >
                              {heightPct > 0 && (
                                <>
                                  <span className="mb-1 hidden text-[11px] font-semibold tabular-nums text-[var(--color-text-secondary)] transition-colors group-hover:text-[var(--color-text-primary)] sm:block">
                                    {formatCompactRupiah(day.revenue)}
                                  </span>
                                  <div
                                    className={`w-full max-w-[34px] rounded-t-[6px] transition-[background-color,transform] duration-200 ease-out ${
                                      isToday
                                        ? 'ptw-admin-bar'
                                        : 'ptw-admin-bar-muted group-hover:bg-[var(--color-accent)]/80'
                                    }`}
                                    style={{
                                      height: `${Math.min(heightPct, 100)}%`,
                                      maxHeight: '100%',
                                    }}
                                  />
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Empty corner cell under Y-axis */}
                    <div aria-hidden="true" />

                    {/* Day labels separated cleanly below baseline */}
                    <div className="mt-2.5 grid grid-cols-7 gap-2 text-center">
                      {reports.weeklyRevenue.map((day, idx) => {
                        const isToday = idx === reports.weeklyRevenue.length - 1;
                        return (
                          <span
                            key={`label-${day.dateKey}`}
                            className={`text-xs ${
                              isToday
                                ? 'font-bold text-[var(--color-text-primary)]'
                                : 'font-medium text-[var(--color-text-muted)]'
                            }`}
                          >
                            {day.dayLabel}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </section>
              );
            })()}

            <section
              aria-labelledby="low-stock-heading"
              className="ptw-admin-card min-w-0 space-y-4 rounded-[var(--ptw-radius-lg)] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
                <div className="flex items-center gap-2">
                  <Warning
                    size={17}
                    weight="bold"
                    aria-hidden="true"
                    className={
                      overview.lowStockVariants.length > 0
                        ? 'text-[var(--color-warning)]'
                        : 'text-[var(--color-success)]'
                    }
                  />
                  <div>
                    <h2
                      id="low-stock-heading"
                      className="font-sans text-base font-bold tracking-tight text-[var(--color-text-primary)]"
                    >
                      Varian Stok Menipis
                    </h2>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      5 bungkus atau kurang
                    </p>
                  </div>
                </div>
                <Link
                  href="/admin/products"
                  className="inline-flex min-h-[36px] items-center text-xs font-semibold text-[var(--color-text-accent)] underline decoration-[var(--color-text-accent)]/40 underline-offset-4 hover:text-[var(--color-text-primary)]"
                >
                  Kelola Semua Produk
                </Link>
              </div>

              {overview.lowStockVariants.length === 0 ? (
                <div className="flex items-start gap-3 py-2">
                  <CoffeeBean
                    size={20}
                    weight="regular"
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-[var(--color-success)]"
                  />
                  <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    Semua varian aktif memiliki stok di atas 5 bungkus. Tidak
                    ada restock mendesak saat ini.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--color-border)]">
                  {overview.lowStockVariants.map((variant) => (
                    <li
                      key={variant.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                          {variant.productName}{' '}
                          <span className="tabular-nums text-[var(--color-text-secondary)]">
                            ({formatGrams(variant.sizeGrams)})
                          </span>
                        </p>
                        <p className="font-mono text-xs tabular-nums text-[var(--color-text-muted)]">
                          {variant.sku}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2 py-0.5 text-xs font-semibold tabular-nums ${
                            variant.stock <= 0
                              ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                              : 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]'
                          }`}
                        >
                          {variant.stock <= 0
                            ? 'Habis (0)'
                            : `Sisa ${variant.stock}`}
                        </span>

                        <button
                          type="button"
                          aria-label={`Adjust stok ${variant.productName} ${formatGrams(variant.sizeGrams)}`}
                          onClick={(event) =>
                            setStockTarget({
                              target: {
                                variantId: variant.id,
                                productName: variant.productName,
                                sku: variant.sku,
                                sizeGrams: variant.sizeGrams,
                                currentStock: variant.stock,
                              },
                              triggerElement: event.currentTarget,
                            })
                          }
                          className="ptw-btn-surface ptw-btn-press inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)]"
                        >
                          + Stok
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      <StockAdjustModal
        target={stockTarget?.target ?? null}
        triggerElement={stockTarget?.triggerElement ?? null}
        onClose={() => setStockTarget(null)}
        onAdjusted={handleStockAdjusted}
      />
    </div>
  );
}
