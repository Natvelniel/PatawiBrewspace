'use client';

import { ShoppingBag, WarningCircle } from '@phosphor-icons/react';
import Link from 'next/link';
import { useEffect } from 'react';
import { CartItemRow } from '@/components/cart/CartItemRow';
import { useCart } from '@/components/cart/CartProvider';
import { MemberBanner } from '@/components/catalog/MemberBanner';
import { StoreStatusBanner } from '@/components/catalog/StoreStatusBanner';
import { useStoreStatus } from '@/components/layout/StoreStatusContext';
import { formatRupiah } from '@/lib/format';
import type { CatalogResponse } from '@/lib/types/domain';

export interface CartViewProps {
  initialCatalog: CatalogResponse | null;
}

export function CartView({ initialCatalog }: CartViewProps) {
  const {
    items,
    isHydrated,
    isMemberActive,
    setIsMemberActive,
    totalItems,
    subtotalRegular,
    activeSubtotal,
    getVariantCartQty,
    getRemainingStockForVariant,
    updateQty,
    removeItem,
    syncCatalog,
  } = useCart();
  const { storeStatus, setStoreStatus } = useStoreStatus();

  useEffect(() => {
    if (!initialCatalog) return;
    setStoreStatus(initialCatalog.storeStatus);
    setIsMemberActive(Boolean(initialCatalog.isMemberActive));
    syncCatalog(initialCatalog.products);
  }, [initialCatalog, setIsMemberActive, setStoreStatus, syncCatalog]);

  const activeStoreStatus = initialCatalog?.storeStatus ?? storeStatus;
  const activeMemberFlag =
    Boolean(initialCatalog?.isMemberActive) || isMemberActive;
  const isClosed = activeStoreStatus?.is_open === false;
  const memberSavings = Math.max(0, subtotalRegular - activeSubtotal);

  return (
    <div>
      <StoreStatusBanner storeStatus={activeStoreStatus} />
      <MemberBanner isMemberActive={activeMemberFlag} />

      <div className="mx-auto max-w-5xl px-4 pt-5 sm:px-6 sm:pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--color-text-primary)] sm:text-3xl">
              Keranjang Belanja
            </h1>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Periksa ukuran kemasan, profil gilingan, dan jumlah pesanan Anda.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-3.5 text-sm font-medium text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
          >
            Tambah Kopi Lain
          </Link>
        </div>

        {!isHydrated ? (
          <div
            role="status"
            aria-label="Memuat keranjang belanja"
            className="mt-6 space-y-3"
          >
            <p className="sr-only">Memuat keranjang belanja...</p>
            {Array.from({ length: 2 }).map((_, index) => (
              <div
                key={index}
                aria-hidden="true"
                className="h-32 rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4"
              >
                <div className="flex items-start gap-3">
                  <div className="h-16 w-16 rounded-[var(--ptw-radius-sm)] bg-[var(--color-border)]/60" />
                  <div className="flex-1 space-y-2">
                    <div className="h-5 w-48 rounded bg-[var(--color-border)]/75" />
                    <div className="h-4 w-32 rounded bg-[var(--color-border)]/55" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <section className="mt-6 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-6 text-center sm:p-10">
            <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-canvas)] text-[var(--color-text-accent)]">
              <ShoppingBag size={24} aria-hidden="true" />
            </span>
            <h2 className="mt-3 font-display text-xl font-bold text-[var(--color-text-primary)]">
              Keranjang belanja masih kosong
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Pilih biji kopi, ukuran kemasan, dan profil gilingan dari katalog
              untuk mulai membuat pesanan.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
              >
                Jelajahi Katalog
              </Link>
              <Link
                href="/menu"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
              >
                Buka QR Menu Kedai
              </Link>
            </div>
          </section>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
            <section aria-label="Daftar item keranjang" className="space-y-3">
              {items.map((item) => (
                <CartItemRow
                  key={item.key}
                  item={item}
                  isMemberActive={activeMemberFlag}
                  otherGrindsQty={getVariantCartQty(
                    item.variantId,
                    item.grindProfile,
                  )}
                  remainingVariantStock={getRemainingStockForVariant(
                    item.variantId,
                    item.stock,
                  )}
                  onUpdateQty={updateQty}
                  onRemove={removeItem}
                />
              ))}
            </section>

            <aside
              aria-label="Ringkasan belanja"
              className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5"
            >
              <h2 className="font-display text-lg font-bold text-[var(--color-text-primary)]">
                Ringkasan Belanja
              </h2>

              <dl className="space-y-2.5 border-t border-[var(--color-border)] pt-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--color-text-secondary)]">
                    Total Item
                  </dt>
                  <dd className="font-semibold tabular-nums text-[var(--color-text-primary)]">
                    {totalItems} bungkus
                  </dd>
                </div>

                {activeMemberFlag && memberSavings > 0 && (
                  <div className="flex items-center justify-between gap-2 text-[var(--color-text-accent)]">
                    <dt>Hemat Member B2B</dt>
                    <dd className="font-semibold tabular-nums">
                      -{formatRupiah(memberSavings)}
                    </dd>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5">
                  <dt className="font-semibold text-[var(--color-text-primary)]">
                    Subtotal Produk
                  </dt>
                  <dd className="text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                    {formatRupiah(activeSubtotal)}
                  </dd>
                </div>
              </dl>

              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                Ongkos kirim dihitung pada tahap checkout sesuai metode
                pengiriman pilihan Anda.
              </p>

              {isClosed && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/35 bg-[var(--color-danger-bg)] p-3 text-xs text-[var(--color-danger)]"
                >
                  <WarningCircle
                    size={16}
                    weight="bold"
                    aria-hidden="true"
                    className="mt-0.5 shrink-0"
                  />
                  <p>
                    Pemesanan baru sedang ditutup sementara:{' '}
                    {activeStoreStatus.closed_message}
                  </p>
                </div>
              )}

              <Link
                href="/checkout"
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-3 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
              >
                Lanjut ke Checkout
              </Link>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
