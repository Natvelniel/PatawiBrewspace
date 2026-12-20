'use client';

import {
  ArrowClockwise,
  ArrowRight,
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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-strong)] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-text-accent)]">
            Patawi Roastery Ops
          </p>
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
          className="ptw-btn-surface inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)]"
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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div
                className={`ptw-admin-card ptw-admin-card-interactive flex flex-col justify-between gap-4 rounded-[var(--ptw-radius-lg)] p-5 ${
                  overview.pendingOrdersCount > 0
                    ? 'border-l-[4px] border-l-[var(--color-accent)]'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[var(--color-text-secondary)]">
                      Perlu Diproses
                    </p>
                    <p
                      className={`font-sans text-3xl font-bold tabular-nums leading-none tracking-tight ${
                        overview.pendingOrdersCount > 0
                          ? 'text-[var(--color-text-accent)]'
                          : 'text-[var(--color-text-primary)]'
                      }`}
                    >
                      {overview.pendingOrdersCount}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="ptw-icon-well flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-[var(--color-text-accent)]"
                  >
                    <Receipt size={20} weight="duotone" />
                  </span>
                </div>
                <div className="space-y-3 border-t border-[var(--color-border)] pt-3">
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Baru &amp; menunggu bayar
                  </p>
                  <Link
                    href="/admin/orders?status=Baru"
                    className={`inline-flex min-h-[40px] w-full items-center justify-between rounded-[var(--ptw-radius-md)] px-3.5 py-2 text-xs font-semibold ${
                      overview.pendingOrdersCount > 0
                        ? 'ptw-btn-terracotta'
                        : 'ptw-btn-surface text-[var(--color-text-primary)]'
                    }`}
                  >
                    <span>Cek Antrean Baru</span>
                    <ArrowRight size={14} weight="bold" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="ptw-admin-card ptw-admin-card-interactive flex flex-col justify-between gap-4 rounded-[var(--ptw-radius-lg)] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[var(--color-text-secondary)]">
                      Pesanan Berjalan
                    </p>
                    <p className="font-sans text-3xl font-bold tabular-nums leading-none tracking-tight text-[var(--color-text-primary)]">
                      {overview.processingOrdersCount}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="ptw-icon-well flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-[var(--color-text-primary)]"
                  >
                    <Package size={20} weight="duotone" />
                  </span>
                </div>
                <div className="space-y-3 border-t border-[var(--color-border)] pt-3">
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Diproses, siap, atau dikirim
                  </p>
                  <Link
                    href="/admin/orders?status=Diproses"
                    className="ptw-btn-surface inline-flex min-h-[40px] w-full items-center justify-between rounded-[var(--ptw-radius-md)] px-3.5 py-2 text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    <span>Lihat Pesanan Berjalan</span>
                    <ArrowRight size={14} weight="bold" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div
                className={`ptw-admin-card ptw-admin-card-interactive flex flex-col justify-between gap-4 rounded-[var(--ptw-radius-lg)] p-5 ${
                  overview.pendingMembersCount > 0
                    ? 'border-l-[4px] border-l-[var(--color-warning)]'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[var(--color-text-secondary)]">
                      Pengajuan Member
                    </p>
                    <p
                      className={`font-sans text-3xl font-bold tabular-nums leading-none tracking-tight ${
                        overview.pendingMembersCount > 0
                          ? 'text-[var(--color-warning)]'
                          : 'text-[var(--color-text-primary)]'
                      }`}
                    >
                      {overview.pendingMembersCount}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="ptw-icon-well flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-[var(--color-warning)]"
                  >
                    <UsersThree size={20} weight="duotone" />
                  </span>
                </div>
                <div className="space-y-3 border-t border-[var(--color-border)] pt-3">
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Menunggu persetujuan B2B
                  </p>
                  <Link
                    href="/admin/members?memberStatus=pending"
                    className="ptw-btn-surface inline-flex min-h-[40px] w-full items-center justify-between rounded-[var(--ptw-radius-md)] px-3.5 py-2 text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    <span>Tinjau Member</span>
                    <ArrowRight size={14} weight="bold" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="ptw-admin-kpi-hero flex flex-col justify-between gap-4 rounded-[var(--ptw-radius-lg)] p-5 text-[var(--ptw-ivory-50)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[var(--ptw-gold-200)]">
                      Omzet Lunas Hari Ini
                    </p>
                    <p className="truncate font-sans text-2xl font-bold tabular-nums leading-tight tracking-tight text-[var(--ptw-ivory-50)]">
                      {formatRupiah(overview.todayPaidRevenue)}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="ptw-icon-well-dark flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-[var(--ptw-crema-300)]"
                  >
                    <CurrencyCircleDollar size={21} weight="duotone" />
                  </span>
                </div>
                <div className="space-y-3 border-t border-[var(--ptw-crema-300)]/18 pt-3">
                  <p className="text-xs tabular-nums text-[var(--ptw-sand-200)]">
                    <span>{overview.todayOrderCount} pesanan</span> hari ini
                    (WIB)
                  </p>
                  <Link
                    href="/admin/orders"
                    className="ptw-btn-crema inline-flex min-h-[40px] w-full items-center justify-between rounded-[var(--ptw-radius-md)] px-3.5 py-2 text-xs font-semibold"
                  >
                    <span>Buka Semua Pesanan</span>
                    <ArrowRight size={14} weight="bold" aria-hidden="true" />
                  </Link>
                </div>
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
                      href="/admin/vouchers"
                      className="ptw-btn-surface inline-flex min-h-[40px] items-center rounded-[var(--ptw-radius-md)] px-3 text-xs font-semibold text-[var(--color-text-accent)]"
                    >
                      Kelola Voucher
                    </Link>
                  </div>

                  <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="ptw-admin-well rounded-[var(--ptw-radius-md)] px-3.5 py-3">
                      <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                        Total Omzet Lunas
                      </dt>
                      <dd className="mt-1 font-sans text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                        {formatRupiah(reports.totalRevenue)}
                      </dd>
                    </div>
                    <div className="ptw-admin-well rounded-[var(--ptw-radius-md)] px-3.5 py-3">
                      <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                        Rata-rata (AOV)
                      </dt>
                      <dd className="mt-1 font-sans text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                        {formatRupiah(reports.aov)}
                      </dd>
                    </div>
                    <div className="ptw-admin-well rounded-[var(--ptw-radius-md)] px-3.5 py-3">
                      <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                        Selesai / Total
                      </dt>
                      <dd className="mt-1 font-sans text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                        {reports.completedOrdersCount} /{' '}
                        {reports.totalOrdersCount}
                      </dd>
                    </div>
                  </dl>

                  <div className="ptw-admin-well relative rounded-[var(--ptw-radius-md)] p-4">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-4 bottom-10 top-10 flex flex-col justify-between"
                    >
                      <span className="border-t border-dashed border-[var(--color-border-strong)]" />
                      <span className="border-t border-dashed border-[var(--color-border-strong)]" />
                      <span className="border-t border-[var(--color-border-strong)]" />
                    </div>
                    <div className="relative z-10 grid grid-cols-7 gap-2">
                      {reports.weeklyRevenue.map((day, idx) => {
                        const isToday = idx === reports.weeklyRevenue.length - 1;
                        const heightPct =
                          maxDayRevenue > 0 && day.revenue > 0
                            ? Math.max(8, Math.round((day.revenue / maxDayRevenue) * 100))
                            : 0;
                        return (
                          <div
                            key={day.dateKey}
                            className="group flex flex-col items-center gap-1.5 text-center"
                            title={`${day.dayLabel}: ${formatRupiah(day.revenue)} (${day.ordersCount} pesanan)`}
                          >
                            <span className="text-xs font-semibold tabular-nums text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)]">
                              {day.revenue > 0
                                ? formatCompactRupiah(day.revenue)
                                : '0'}
                            </span>
                            <div className="flex h-32 w-full items-end justify-center px-1">
                              {heightPct > 0 ? (
                                <div
                                  className={`w-full max-w-[38px] rounded-t-[8px] transition-[height,opacity] duration-150 group-hover:opacity-90 ${
                                    isToday
                                      ? 'ptw-admin-bar'
                                      : 'ptw-admin-bar-muted group-hover:brightness-95'
                                  }`}
                                  style={{ height: `${heightPct}%` }}
                                />
                              ) : (
                                <div className="h-[3px] w-full max-w-[38px] rounded-full bg-[var(--color-border-strong)]" />
                              )}
                            </div>
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs ${
                                isToday
                                  ? 'bg-[var(--color-bg-anchor)] font-bold text-[var(--ptw-gold-200)]'
                                  : 'font-medium text-[var(--color-text-secondary)]'
                              }`}
                            >
                              {day.dayLabel}
                            </span>
                          </div>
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
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ring-1 ring-inset ${
                      overview.lowStockVariants.length > 0
                        ? 'bg-[var(--color-warning-bg)] text-[var(--color-warning)] ring-[var(--color-warning)]/25'
                        : 'bg-[var(--color-success-bg)] text-[var(--color-success)] ring-[var(--color-success)]/25'
                    }`}
                  >
                    <Warning size={18} weight="bold" />
                  </span>
                  <div>
                    <h2
                      id="low-stock-heading"
                      className="font-sans text-base font-bold tracking-tight text-[var(--color-text-primary)]"
                    >
                      Varian Stok Menipis
                    </h2>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      5 bungkus atau kurang
                    </p>
                  </div>
                </div>
                <Link
                  href="/admin/products"
                  className="ptw-btn-surface inline-flex min-h-[40px] items-center rounded-[var(--ptw-radius-md)] px-3 text-xs font-semibold text-[var(--color-text-accent)]"
                >
                  Kelola Semua Produk
                </Link>
              </div>

              {overview.lowStockVariants.length === 0 ? (
                <div className="ptw-admin-well flex items-center gap-3 rounded-[var(--ptw-radius-md)] p-4">
                  <CoffeeBean
                    size={22}
                    weight="duotone"
                    aria-hidden="true"
                    className="shrink-0 text-[var(--color-success)]"
                  />
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    Semua varian aktif memiliki stok di atas 5 bungkus. Tidak
                    ada restock mendesak saat ini.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--color-border)] rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-soft)]/50">
                  {overview.lowStockVariants.map((variant) => (
                    <li
                      key={variant.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 transition-colors duration-150 hover:bg-[var(--color-bg-soft)]"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                          {variant.productName}{' '}
                          <span className="tabular-nums text-[var(--color-text-secondary)]">
                            ({formatGrams(variant.sizeGrams)})
                          </span>
                        </p>
                        <p className="inline-flex items-center rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-oat)] px-2 py-0.5 font-mono text-xs tabular-nums text-[var(--color-text-secondary)]">
                          SKU: {variant.sku}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2.5 py-1 text-xs font-bold tabular-nums ring-1 ring-inset ${
                            variant.stock <= 0
                              ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)] ring-[var(--color-danger)]/25'
                              : 'bg-[var(--color-warning-bg)] text-[var(--color-warning)] ring-[var(--color-warning)]/25'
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
                          className="ptw-btn-surface inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)]"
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
