'use client';

import {
  ArrowClockwise,
  CoffeeBean,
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-sans text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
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
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/40 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-soft)]"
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
              <div className="flex flex-col justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
                    Perlu Diproses
                  </p>
                  <p
                    className={`font-sans text-2xl font-bold tabular-nums tracking-tight ${
                      overview.pendingOrdersCount > 0
                        ? 'text-[var(--color-text-accent)]'
                        : 'text-[var(--color-text-primary)]'
                    }`}
                  >
                    {overview.pendingOrdersCount}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Baru &amp; menunggu bayar
                  </p>
                </div>
                <Link
                  href="/admin/orders?status=Baru"
                  className={`inline-flex min-h-[40px] w-fit items-center rounded-[var(--ptw-radius-md)] px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                    overview.pendingOrdersCount > 0
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] hover:bg-[var(--btn-primary-hover)] hover:text-white'
                      : 'border border-[var(--color-border-strong)] bg-[var(--color-bg-soft)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-oat)]'
                  }`}
                >
                  Cek Antrean Baru
                </Link>
              </div>

              <div className="flex flex-col justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
                    Pesanan Berjalan
                  </p>
                  <p className="font-sans text-2xl font-bold tabular-nums tracking-tight text-[var(--color-text-primary)]">
                    {overview.processingOrdersCount}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Diproses, siap, atau dikirim
                  </p>
                </div>
                <Link
                  href="/admin/orders?status=Diproses"
                  className="inline-flex min-h-[40px] w-fit items-center rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-oat)]"
                >
                  Lihat Pesanan Berjalan
                </Link>
              </div>

              <div className="flex flex-col justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
                    Pengajuan Member B2B
                  </p>
                  <p
                    className={`font-sans text-2xl font-bold tabular-nums tracking-tight ${
                      overview.pendingMembersCount > 0
                        ? 'text-[var(--color-warning)]'
                        : 'text-[var(--color-text-primary)]'
                    }`}
                  >
                    {overview.pendingMembersCount}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Menunggu persetujuan admin
                  </p>
                </div>
                <Link
                  href="/admin/members?memberStatus=pending"
                  className="inline-flex min-h-[40px] w-fit items-center rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-oat)]"
                >
                  Tinjau Member
                </Link>
              </div>

              <div className="flex flex-col justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
                    Omzet Lunas Hari Ini
                  </p>
                  <p className="font-sans text-2xl font-bold tabular-nums tracking-tight text-[var(--color-text-primary)]">
                    {formatRupiah(overview.todayPaidRevenue)}
                  </p>
                  <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                    <span>{overview.todayOrderCount} pesanan</span> hari ini
                    (WIB)
                  </p>
                </div>
                <Link
                  href="/admin/orders"
                  className="inline-flex min-h-[40px] w-fit items-center rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-oat)]"
                >
                  Buka Semua Pesanan
                </Link>
              </div>
            </div>
          </section>

          <div
            className={`grid grid-cols-1 gap-5 lg:items-start ${
              reports ? 'lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]' : ''
            }`}
          >
            {reports && (() => {
              const maxDayRevenue = Math.max(
                0,
                ...reports.weeklyRevenue.map((d) => d.revenue),
              );
              return (
                <section
                  aria-labelledby="weekly-report-heading"
                  className="min-w-0 space-y-5 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5"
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
                      href="/admin/vouchers"
                      className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] px-2 text-xs font-semibold text-[var(--color-text-accent)] underline underline-offset-4 hover:text-[var(--color-text-primary)]"
                    >
                      Kelola Voucher
                    </Link>
                  </div>

                  <dl className="grid grid-cols-1 gap-4 border-y border-[var(--color-border)] py-3.5 sm:grid-cols-3">
                    <div>
                      <dt className="text-xs text-[var(--color-text-secondary)]">
                        Total Omzet Lunas
                      </dt>
                      <dd className="mt-0.5 font-sans text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                        {formatRupiah(reports.totalRevenue)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--color-text-secondary)]">
                        Rata-rata Pesanan (AOV)
                      </dt>
                      <dd className="mt-0.5 font-sans text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                        {formatRupiah(reports.aov)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--color-text-secondary)]">
                        Pesanan Selesai / Total
                      </dt>
                      <dd className="mt-0.5 font-sans text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                        {reports.completedOrdersCount} /{' '}
                        {reports.totalOrdersCount}
                      </dd>
                    </div>
                  </dl>

                  <div className="grid grid-cols-7 gap-2 pt-1">
                    {reports.weeklyRevenue.map((day) => {
                      const heightPct =
                        maxDayRevenue > 0 && day.revenue > 0
                          ? Math.round((day.revenue / maxDayRevenue) * 100)
                          : 0;
                      return (
                        <div
                          key={day.dateKey}
                          className="flex flex-col items-center gap-1.5 text-center"
                          title={`${day.dayLabel}: ${formatRupiah(day.revenue)} (${day.ordersCount} pesanan)`}
                        >
                          <span className="text-xs font-semibold tabular-nums text-[var(--color-text-secondary)]">
                            {day.ordersCount > 0 ? day.ordersCount : '0'}
                          </span>
                          <div className="flex h-28 w-full items-end justify-center rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-soft)] p-1">
                            {heightPct > 0 ? (
                              <div
                                className="w-full rounded-[var(--ptw-radius-sm)] bg-[var(--color-accent)] transition-[height] duration-150"
                                style={{ height: `${heightPct}%` }}
                              />
                            ) : (
                              <div className="h-[2px] w-full rounded-full bg-[var(--color-border-strong)]" />
                            )}
                          </div>
                          <span className="text-xs font-medium text-[var(--color-text-primary)]">
                            {day.dayLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })()}

            <section
              aria-labelledby="low-stock-heading"
              className="min-w-0 space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Warning
                    size={18}
                    weight="bold"
                    aria-hidden="true"
                    className={
                      overview.lowStockVariants.length > 0
                        ? 'text-[var(--color-warning)]'
                        : 'text-[var(--color-success)]'
                    }
                  />
                  <h2
                    id="low-stock-heading"
                    className="font-sans text-base font-bold tracking-tight text-[var(--color-text-primary)]"
                  >
                    Varian Stok Menipis (5 atau Kurang)
                  </h2>
                </div>
                <Link
                  href="/admin/products"
                  className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] px-2 text-xs font-semibold text-[var(--color-text-accent)] underline underline-offset-4 hover:text-[var(--color-text-primary)]"
                >
                  Kelola Semua Produk
                </Link>
              </div>

              {overview.lowStockVariants.length === 0 ? (
                <div className="flex items-center gap-3 rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-soft)] p-4">
                  <CoffeeBean
                    size={20}
                    aria-hidden="true"
                    className="shrink-0 text-[var(--color-success)]"
                  />
                  <p className="text-sm text-[var(--color-text-secondary)]">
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
                        <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                          SKU: {variant.sku}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span
                          className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2.5 py-1 text-xs font-bold tabular-nums ${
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
                          className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-oat)]"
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
