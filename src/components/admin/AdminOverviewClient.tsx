'use client';

import {
  ArrowClockwise,
  CoffeeBean,
  Package,
  Receipt,
  UsersThree,
  Warning,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { useState } from 'react';
import { extractApiErrorMessage } from '@/components/admin/admin-labels';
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-[var(--color-text-primary)] sm:text-3xl">
            Ringkasan Operasional
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Kontrol status buka toko, antrean pesanan aktif, pengajuan member,
            dan stok varian yang perlu segera disangrai.
          </p>
        </div>

        <button
          type="button"
          disabled={isRefreshing}
          aria-busy={isRefreshing}
          onClick={() => void refreshOverview()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
        >
          <ArrowClockwise size={16} aria-hidden="true" />
          <span>{isRefreshing ? 'Memuat...' : 'Muat Ulang'}</span>
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-4 text-sm text-[var(--color-danger)]"
        >
          <p className="font-semibold">{errorMessage}</p>
          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => void refreshOverview()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-canvas)]"
          >
            <ArrowClockwise size={14} aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {!overview && isRefreshing && (
        <div role="status" aria-label="Memuat ringkasan admin" className="space-y-4">
          <span className="sr-only">Memuat ringkasan admin...</span>
          <div className="h-44 animate-pulse rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)]" />
          <div className="h-52 animate-pulse rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)]" />
        </div>
      )}

      {overview && (
        <>
          <StoreTogglePanel
            key={refreshVersion}
            initialStatus={overview.storeStatus}
            onUpdated={handleStoreStatusUpdated}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_0.65fr] lg:items-start">
            <section
              aria-labelledby="action-queues-heading"
              className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 sm:p-6"
            >
              <h2
                id="action-queues-heading"
                className="font-display text-xl font-bold text-[var(--color-text-primary)]"
              >
                Antrean Tindakan
              </h2>

              <ul className="divide-y divide-[var(--color-border)]">
                <li className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-canvas)] text-[var(--color-text-accent)]">
                      <Receipt size={20} weight="bold" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[var(--color-text-primary)]">
                        Pesanan Perlu Diproses:{' '}
                        <span className="tabular-nums">
                          {overview.pendingOrdersCount}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        Mencakup pesanan berstatus Menunggu Pembayaran dan Baru.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/admin/orders?status=Baru"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-xs font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
                  >
                    Cek Antrean Baru
                  </Link>
                </li>

                <li className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
                      <Package size={20} weight="bold" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[var(--color-text-primary)]">
                        Pesanan Berjalan:{' '}
                        <span className="tabular-nums">
                          {overview.processingOrdersCount}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        Berstatus Diproses, Siap Diambil, atau Dikirim.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/admin/orders?status=Diproses"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
                  >
                    Kelola Pengiriman
                  </Link>
                </li>

                <li className="flex flex-wrap items-center justify-between gap-3 py-3.5 last:pb-0">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-warning-bg)] text-[var(--color-warning)]">
                      <UsersThree size={20} weight="bold" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[var(--color-text-primary)]">
                        Pengajuan Member B2B:{' '}
                        <span className="tabular-nums">
                          {overview.pendingMembersCount}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        Mitra kedai dan reseller menunggu persetujuan admin.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/admin/members?memberStatus=pending"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
                  >
                    Tinjau Member
                  </Link>
                </li>
              </ul>
            </section>

            <section
              aria-labelledby="today-summary-heading"
              className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--color-bg-anchor)] bg-[var(--color-bg-anchor)] p-5 text-[var(--color-text-on-anchor)] sm:p-6"
            >
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[var(--ptw-caramel-400)]">
                  Hari ini (WIB)
                </p>
                <h2
                  id="today-summary-heading"
                  className="font-display text-xl font-bold text-[var(--ptw-ivory-50)]"
                >
                  Ringkasan Hari Ini
                </h2>
              </div>

              <dl className="space-y-4 border-t border-[var(--ptw-cream-100)]/15 pt-4">
                <div>
                  <dt className="text-xs text-[var(--ptw-sand-200)]">
                    Total Pesanan Masuk Hari Ini
                  </dt>
                  <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--ptw-ivory-50)]">
                    {overview.todayOrderCount} pesanan
                  </dd>
                </div>

                <div>
                  <dt className="text-xs text-[var(--ptw-sand-200)]">
                    Pendapatan Lunas Hari Ini
                  </dt>
                  <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--ptw-caramel-400)]">
                    {formatRupiah(overview.todayPaidRevenue)}
                  </dd>
                </div>
              </dl>

              <div className="pt-1">
                <Link
                  href="/admin/orders"
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-white"
                >
                  Buka Semua Pesanan
                </Link>
              </div>
            </section>
          </div>

          <section
            aria-labelledby="low-stock-heading"
            className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
              <div className="flex items-center gap-2.5">
                <Warning
                  size={20}
                  weight="bold"
                  aria-hidden="true"
                  className="text-[var(--color-warning)]"
                />
                <h2
                  id="low-stock-heading"
                  className="font-display text-xl font-bold text-[var(--color-text-primary)]"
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
              <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="flex items-center gap-3">
                  <CoffeeBean
                    size={22}
                    aria-hidden="true"
                    className="text-[var(--color-success)]"
                  />
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    Semua varian aktif memiliki stok di atas 5 bungkus. Tidak
                    ada restock mendesak saat ini.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--color-border)]">
                {overview.lowStockVariants.map((variant) => (
                  <li
                    key={variant.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        {variant.productName}{' '}
                        <span className="tabular-nums">
                          ({formatGrams(variant.sizeGrams)})
                        </span>
                      </p>
                      <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                        SKU: {variant.sku}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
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
                        className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-secondary-bg)] px-4 py-2 text-xs font-semibold text-[var(--btn-secondary-fg)] transition-colors duration-150 hover:bg-[var(--color-bg-anchor-deep)]"
                      >
                        + Stok
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {reports && (() => {
            const maxDayRevenue = Math.max(
              0,
              ...reports.weeklyRevenue.map((d) => d.revenue),
            );
            return (
              <section
                aria-labelledby="weekly-report-heading"
                className="space-y-5 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--color-border)] pb-3">
                  <div>
                    <h2
                      id="weekly-report-heading"
                      className="font-display text-xl font-bold text-[var(--color-text-primary)]"
                    >
                      Omzet Lunas 7 Hari Terakhir (WIB)
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                      Hanya menghitung pesanan berstatus lunas yang tidak dibatalkan atau kedaluwarsa.
                    </p>
                  </div>
                  <Link
                    href="/admin/vouchers"
                    className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] px-2 text-xs font-semibold text-[var(--color-text-accent)] underline underline-offset-4 hover:text-[var(--color-text-primary)]"
                  >
                    Kelola Voucher
                  </Link>
                </div>

                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-soft)] p-3.5">
                    <dt className="text-xs text-[var(--color-text-secondary)]">
                      Total Omzet Lunas
                    </dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                      {formatRupiah(reports.totalRevenue)}
                    </dd>
                  </div>
                  <div className="rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-soft)] p-3.5">
                    <dt className="text-xs text-[var(--color-text-secondary)]">
                      Rata-rata Nilai Pesanan (AOV)
                    </dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                      {formatRupiah(reports.aov)}
                    </dd>
                  </div>
                  <div className="rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-soft)] p-3.5">
                    <dt className="text-xs text-[var(--color-text-secondary)]">
                      Pesanan Selesai / Total
                    </dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                      {reports.completedOrdersCount} / {reports.totalOrdersCount}
                    </dd>
                  </div>
                </dl>

                <div className="grid grid-cols-7 gap-2 pt-2">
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
                        <div className="flex h-28 w-full items-end justify-center rounded-[6px] bg-[var(--color-bg-oat)]/60 p-1">
                          {heightPct > 0 ? (
                            <div
                              className="w-full rounded-[4px] bg-[var(--color-accent)] transition-all"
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
