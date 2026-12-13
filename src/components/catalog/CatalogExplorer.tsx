'use client';

import {
  ArrowClockwise,
  MagnifyingGlass,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { MemberBanner } from '@/components/catalog/MemberBanner';
import { ProductCard } from '@/components/catalog/ProductCard';
import { StoreStatusBanner } from '@/components/catalog/StoreStatusBanner';
import { VariantGrindSheet } from '@/components/catalog/VariantGrindSheet';
import { useStoreStatus } from '@/components/layout/StoreStatusContext';
import type { CatalogResponse, ProductDto } from '@/lib/types/domain';

export interface CatalogExplorerProps {
  initialCatalog: CatalogResponse | null;
  initialError?: string | null;
}

export function CatalogExplorer({
  initialCatalog,
  initialError = null,
}: CatalogExplorerProps) {
  const { items, isMemberActive, setIsMemberActive, syncCatalog } = useCart();
  const { storeStatus, setStoreStatus } = useStoreStatus();

  const [catalog, setCatalog] = useState<CatalogResponse | null>(initialCatalog);
  const [error, setError] = useState<string | null>(initialError);
  const [isLoading, setIsLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedRoastId, setSelectedRoastId] = useState<string>('all');

  const [sheetState, setSheetState] = useState<{
    product: ProductDto | null;
    trigger: HTMLElement | null;
  }>({ product: null, trigger: null });

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!catalog) return;
    setStoreStatus(catalog.storeStatus);
    setIsMemberActive(Boolean(catalog.isMemberActive));
    syncCatalog(catalog.products);
  }, [catalog, setIsMemberActive, setStoreStatus, syncCatalog]);

  const handleRetry = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/catalog', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('Permintaan katalog gagal');
      }
      const nextCatalog = (await response.json()) as CatalogResponse;
      setCatalog(nextCatalog);
      setError(null);
    } catch {
      setError('Gagal memuat katalog. Coba lagi.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of catalog?.categories ?? []) {
      map.set(category.id, category.name);
    }
    return map;
  }, [catalog?.categories]);

  const roastNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const roast of catalog?.roastLevels ?? []) {
      map.set(roast.id, roast.name);
    }
    return map;
  }, [catalog?.roastLevels]);

  const productCartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.productId, (map.get(item.productId) ?? 0) + item.qty);
    }
    return map;
  }, [items]);

  const filteredProducts = useMemo(() => {
    const products = catalog?.products ?? [];
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return products.filter((product) => {
      if (
        selectedCategoryId !== 'all' &&
        product.categoryId !== selectedCategoryId
      ) {
        return false;
      }
      if (selectedRoastId !== 'all' && product.roastId !== selectedRoastId) {
        return false;
      }
      if (normalizedQuery.length > 0) {
        const categoryName = product.categoryId
          ? categoryNameMap.get(product.categoryId) ?? ''
          : '';
        const roastName = product.roastId
          ? roastNameMap.get(product.roastId) ?? ''
          : '';
        const haystack = [
          product.name,
          product.tastingNotes,
          product.description,
          categoryName,
          roastName,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    });
  }, [
    catalog?.products,
    searchQuery,
    selectedCategoryId,
    selectedRoastId,
    categoryNameMap,
    roastNameMap,
  ]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedCategoryId !== 'all' ||
    selectedRoastId !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategoryId('all');
    setSelectedRoastId('all');
  };

  const activeStoreStatus = catalog?.storeStatus ?? storeStatus;
  const activeMemberFlag = Boolean(catalog?.isMemberActive) || isMemberActive;

  return (
    <div>
      <StoreStatusBanner storeStatus={activeStoreStatus} />
      <MemberBanner isMemberActive={activeMemberFlag} />

      <section className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 sm:pt-8">
        <div className="overflow-hidden rounded-[var(--ptw-radius-lg)] bg-[var(--color-bg-anchor)] px-5 py-7 text-[var(--color-text-on-anchor)] sm:px-8 sm:py-10">
          <div className="grid items-center gap-6 md:grid-cols-[1.35fr_0.9fr] md:gap-8">
            <div className="space-y-4">
              <h1 className="font-display text-[32px] font-bold leading-[1.15] tracking-[-0.02em] text-[var(--color-text-on-anchor)] md:text-[44px]">
                Biji kopi sangrai segar dari Purwokerto Utara
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[var(--color-text-on-anchor)]/90">
                Disangrai harian di Patawi Coffee Roastery untuk seduhan
                rumahan dan mitra kedai, dengan pilihan gilingan presisi sesuai
                alat seduh Anda.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#katalog"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
                >
                  Lihat Katalog Biji
                </a>
                <Link
                  href="/menu"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--color-accent)]/60 bg-[var(--color-bg-anchor-deep)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-on-anchor)] transition-colors duration-150 hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                >
                  Buka QR Menu Kedai
                </Link>
              </div>
            </div>

            <div className="flex justify-center md:justify-end">
              <div className="w-full max-w-[260px] overflow-hidden rounded-[var(--ptw-radius-md)] border border-[var(--color-accent)]/30 bg-[var(--color-bg-canvas)] md:max-w-[300px]">
                <img
                  src="/img/fijne.svg"
                  alt="Kemasan biji kopi sangrai Fijne Arabica Patawi Coffee Roastery"
                  width={400}
                  height={400}
                  fetchPriority="high"
                  className="aspect-square h-auto w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="katalog"
        aria-labelledby="katalog-heading"
        className="mx-auto max-w-6xl px-4 pt-7 sm:px-6 sm:pt-10"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="katalog-heading"
              className="font-display text-[22px] font-semibold leading-tight text-[var(--color-text-primary)] sm:text-[26px]"
            >
              Katalog Biji Kopi
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Pilih ukuran kemasan dan profil gilingan sebelum masuk keranjang.
            </p>
          </div>
          {catalog && !error && !isLoading && (
            <p className="text-xs font-medium tabular-nums text-[var(--color-text-secondary)]">
              Menampilkan {filteredProducts.length} dari {catalog.products.length} produk
            </p>
          )}
        </div>

        <div className="mt-5 space-y-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3.5 sm:p-4">
          <div>
            <label
              htmlFor="catalog-search"
              className="mb-1.5 block text-xs font-semibold text-[var(--color-text-secondary)]"
            >
              Cari biji kopi atau catatan rasa
            </label>
            <div className="relative flex items-center">
              <MagnifyingGlass
                size={18}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 text-[var(--color-text-secondary)]"
              />
              <input
                ref={searchInputRef}
                id="catalog-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Contoh: Fijne, Robusta, karamel..."
                className="min-h-[44px] w-full rounded-[var(--ptw-radius-sm)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] pl-10 pr-12 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)]/70"
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-0 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--ptw-radius-sm)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-canvas)] hover:text-[var(--color-text-primary)]"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {catalog && (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <span className="shrink-0 text-xs font-semibold text-[var(--color-text-secondary)]">
                  Kategori
                </span>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
                  <button
                    type="button"
                    aria-pressed={selectedCategoryId === 'all'}
                    onClick={() => setSelectedCategoryId('all')}
                    className={`inline-flex min-h-[44px] shrink-0 items-center rounded-[var(--ptw-radius-sm)] border px-3 text-xs font-semibold transition-colors duration-150 ${
                      selectedCategoryId === 'all'
                        ? 'border-[var(--color-text-accent)] bg-[var(--color-bg-anchor)] text-[var(--color-text-on-anchor)]'
                        : 'border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]'
                    }`}
                  >
                    Semua
                  </button>
                  {catalog.categories.map((category) => {
                    const active = selectedCategoryId === category.id;
                    return (
                      <button
                        key={category.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedCategoryId(category.id)}
                        className={`inline-flex min-h-[44px] shrink-0 items-center rounded-[var(--ptw-radius-sm)] border px-3 text-xs font-semibold transition-colors duration-150 ${
                          active
                            ? 'border-[var(--color-text-accent)] bg-[var(--color-bg-anchor)] text-[var(--color-text-on-anchor)]'
                            : 'border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]'
                        }`}
                      >
                        {category.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <span className="shrink-0 text-xs font-semibold text-[var(--color-text-secondary)]">
                  Roast Level
                </span>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
                  <button
                    type="button"
                    aria-pressed={selectedRoastId === 'all'}
                    onClick={() => setSelectedRoastId('all')}
                    className={`inline-flex min-h-[44px] shrink-0 items-center rounded-[var(--ptw-radius-sm)] border px-3 text-xs font-semibold transition-colors duration-150 ${
                      selectedRoastId === 'all'
                        ? 'border-[var(--color-text-accent)] bg-[var(--color-bg-anchor)] text-[var(--color-text-on-anchor)]'
                        : 'border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]'
                    }`}
                  >
                    Semua
                  </button>
                  {catalog.roastLevels.map((roast) => {
                    const active = selectedRoastId === roast.id;
                    return (
                      <button
                        key={roast.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedRoastId(roast.id)}
                        className={`inline-flex min-h-[44px] shrink-0 items-center rounded-[var(--ptw-radius-sm)] border px-3 text-xs font-semibold transition-colors duration-150 ${
                          active
                            ? 'border-[var(--color-text-accent)] bg-[var(--color-bg-anchor)] text-[var(--color-text-on-anchor)]'
                            : 'border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]'
                        }`}
                      >
                        {roast.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6">
          {isLoading ? (
            <div role="status" aria-label="Memuat katalog biji kopi">
              <p className="sr-only">Memuat katalog biji kopi...</p>
              <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 lg:grid-cols-3 lg:gap-6">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div
                    key={index}
                    aria-hidden="true"
                    className="overflow-hidden rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-surface)]"
                  >
                    <div className="aspect-square w-full bg-[var(--color-border)]/55" />
                    <div className="space-y-3 p-4">
                      <div className="h-3 w-24 rounded bg-[var(--color-border)]/70" />
                      <div className="h-5 w-3/4 rounded bg-[var(--color-border)]/80" />
                      <div className="h-4 w-full rounded bg-[var(--color-border)]/55" />
                      <div className="h-11 w-full rounded-[var(--ptw-radius-md)] bg-[var(--color-border)]/75" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex flex-col items-start gap-4 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/35 bg-[var(--color-bg-surface)] p-6"
            >
              <div className="flex items-start gap-3 text-[var(--color-danger)]">
                <WarningCircle
                  size={24}
                  weight="bold"
                  aria-hidden="true"
                  className="mt-0.5 shrink-0"
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-[var(--color-text-primary)]">
                    Katalog belum dapat dimuat
                  </h3>
                  <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                    {error}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
              >
                <ArrowClockwise size={18} aria-hidden="true" />
                <span>Coba Lagi</span>
              </button>
            </div>
          ) : !catalog || catalog.products.length === 0 ? (
            <div className="rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-6 text-center sm:p-8">
              <h3 className="font-display text-xl font-bold text-[var(--color-text-primary)]">
                Katalog biji kopi sedang kosong
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Belum ada varian biji kopi aktif saat ini. Muat ulang halaman
                untuk memeriksa pembaruan stok roastery.
              </p>
              <button
                type="button"
                onClick={handleRetry}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
              >
                <ArrowClockwise size={18} aria-hidden="true" />
                <span>Muat Ulang Katalog</span>
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-6 text-center sm:p-8">
              <h3 className="font-display text-xl font-bold text-[var(--color-text-primary)]">
                Tidak ada biji kopi yang cocok dengan filter ini
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Ubah kata kunci pencarian atau setel ulang filter kategori dan
                roast level untuk melihat seluruh katalog.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-5 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
                >
                  Reset Filter
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 min-[360px]:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  categoryName={
                    product.categoryId
                      ? categoryNameMap.get(product.categoryId) ?? ''
                      : ''
                  }
                  roastName={
                    product.roastId
                      ? roastNameMap.get(product.roastId) ?? ''
                      : ''
                  }
                  isMemberActive={activeMemberFlag}
                  inCartQty={productCartQtyMap.get(product.id) ?? 0}
                  onSelectProduct={(selected, trigger) =>
                    setSheetState({ product: selected, trigger })
                  }
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <VariantGrindSheet
        product={sheetState.product}
        isMemberActive={activeMemberFlag}
        triggerElement={sheetState.trigger}
        onClose={() => setSheetState({ product: null, trigger: null })}
      />
    </div>
  );
}
