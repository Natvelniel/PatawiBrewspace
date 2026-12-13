'use client';

import {
  ArrowClockwise,
  Plus,
  QrCode,
  WarningCircle,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { MemberBanner } from '@/components/catalog/MemberBanner';
import { StoreStatusBanner } from '@/components/catalog/StoreStatusBanner';
import { VariantGrindSheet } from '@/components/catalog/VariantGrindSheet';
import { useStoreStatus } from '@/components/layout/StoreStatusContext';
import { formatGrams, formatRupiah } from '@/lib/format';
import type { CatalogResponse, ProductDto } from '@/lib/types/domain';

export interface QrMenuListProps {
  initialCatalog: CatalogResponse | null;
  initialError?: string | null;
}

const FALLBACK_IMAGE = '/img/placeholder-bean.svg';

interface MenuCategoryGroup {
  id: string;
  name: string;
  products: ProductDto[];
}

function QrMenuRow({
  product,
  roastName,
  isMemberActive,
  inCartQty,
  remainingTotalStock,
  onSelectProduct,
}: {
  product: ProductDto;
  roastName: string;
  isMemberActive: boolean;
  inCartQty: number;
  remainingTotalStock: number;
  onSelectProduct: (product: ProductDto, triggerElement: HTMLElement) => void;
}) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const imgSrc =
    product.imageUrl && product.imageUrl !== failedImageUrl
      ? product.imageUrl
      : FALLBACK_IMAGE;

  const activeVariants = product.variants.filter((v) => v.isActive);
  const availableVariants = activeVariants.filter((v) => v.stock > 0);
  const rawTotalStock = activeVariants.reduce(
    (sum, v) => sum + Math.max(0, v.stock),
    0,
  );
  const hasAnyStock = availableVariants.length > 0;

  const referenceVariants =
    availableVariants.length > 0 ? availableVariants : activeVariants;
  const startingRegular =
    referenceVariants.length > 0
      ? Math.min(...referenceVariants.map((v) => v.priceRegular))
      : 0;
  const startingMember =
    referenceVariants.length > 0
      ? Math.min(...referenceVariants.map((v) => v.priceMember))
      : 0;
  const sizeList = activeVariants.map((v) => formatGrams(v.sizeGrams)).join(', ');

  let stockLabel = 'Tersedia';
  let stockBadgeClass =
    'bg-[var(--color-success-bg)] text-[var(--color-success)]';
  if (!hasAnyStock || rawTotalStock === 0) {
    stockLabel = 'Habis';
    stockBadgeClass =
      'bg-[var(--color-danger-bg)] text-[var(--color-danger)]';
  } else if (remainingTotalStock === 0) {
    stockLabel = 'Penuh di keranjang';
    stockBadgeClass =
      'bg-[var(--color-success-bg)] text-[var(--color-success)]';
  } else if (remainingTotalStock <= 5) {
    stockLabel = `Sisa ${remainingTotalStock}`;
    stockBadgeClass =
      'bg-[var(--color-warning-bg)] text-[var(--color-warning)]';
  }

  return (
    <article className="flex items-start gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-3">
      <img
        src={imgSrc}
        alt={product.name}
        width={64}
        height={64}
        onError={() => {
          if (product.imageUrl && imgSrc !== FALLBACK_IMAGE) {
            setFailedImageUrl(product.imageUrl);
          }
        }}
        className="h-16 w-16 shrink-0 rounded-[var(--ptw-radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)] object-cover"
      />

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <h3 className="font-display text-base font-bold leading-snug text-[var(--color-text-primary)]">
              {product.name}
            </h3>
            {roastName && (
              <span className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-text-secondary)]">
                {roastName}
              </span>
            )}
          </div>
          <span
            className={`shrink-0 rounded-[var(--ptw-radius-sm)] px-2 py-0.5 text-[11px] font-semibold tabular-nums ${stockBadgeClass}`}
          >
            {stockLabel}
          </span>
        </div>

        {(product.tastingNotes || product.description) && (
          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {product.tastingNotes || product.description}
          </p>
        )}

        <div className="flex flex-wrap items-end justify-between gap-2 pt-1">
          <div className="min-w-0 space-y-0.5">
            {isMemberActive ? (
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-sm font-bold tabular-nums text-[var(--color-text-accent)]">
                  {formatRupiah(startingMember)}
                </span>
                <span className="text-xs tabular-nums text-[var(--color-text-secondary)] line-through">
                  {formatRupiah(startingRegular)}
                </span>
              </div>
            ) : (
              <div className="space-y-0.5">
                <p className="text-sm font-bold tabular-nums text-[var(--color-text-primary)]">
                  {formatRupiah(startingRegular)}
                </p>
                {startingMember < startingRegular && (
                  <p className="text-xs font-medium tabular-nums text-[var(--color-text-accent)]">
                    Member: {formatRupiah(startingMember)}
                  </p>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums text-[var(--color-text-secondary)]">
              {sizeList && <span>{sizeList}</span>}
              {inCartQty > 0 && (
                <span className="font-semibold text-[var(--color-success)]">
                  {inCartQty} di keranjang
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={!hasAnyStock}
            onClick={(event) => onSelectProduct(product, event.currentTarget)}
            aria-label={
              hasAnyStock
                ? `Pesan ${product.name}`
                : `${product.name} stok habis`
            }
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-3.5 text-xs font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
          >
            {hasAnyStock ? (
              <>
                <Plus size={16} weight="bold" aria-hidden="true" />
                <span>Pesan</span>
              </>
            ) : (
              <span>Habis</span>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

export function QrMenuList({
  initialCatalog,
  initialError = null,
}: QrMenuListProps) {
  const {
    items,
    isMemberActive,
    setIsMemberActive,
    syncCatalog,
  } = useCart();
  const { storeStatus, setStoreStatus } = useStoreStatus();

  const [catalog, setCatalog] = useState<CatalogResponse | null>(initialCatalog);
  const [error, setError] = useState<string | null>(initialError);
  const [isLoading, setIsLoading] = useState(false);

  const [sheetState, setSheetState] = useState<{
    product: ProductDto | null;
    trigger: HTMLElement | null;
  }>({ product: null, trigger: null });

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
        throw new Error('Permintaan menu gagal');
      }
      const nextCatalog = (await response.json()) as CatalogResponse;
      setCatalog(nextCatalog);
      setError(null);
    } catch {
      setError('Gagal memuat menu kedai. Coba lagi.');
    } finally {
      setIsLoading(false);
    }
  }, []);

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

  // Derive per-variant counts from `items` so SSR and initial hydration share the empty snapshot.
  const variantCartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.variantId, (map.get(item.variantId) ?? 0) + item.qty);
    }
    return map;
  }, [items]);

  const categoryGroups = useMemo<MenuCategoryGroup[]>(() => {
    if (!catalog) return [];
    const byCategory = new Map<string, ProductDto[]>();
    const uncategorized: ProductDto[] = [];

    for (const product of catalog.products) {
      if (!product.categoryId) {
        uncategorized.push(product);
        continue;
      }
      const list = byCategory.get(product.categoryId) ?? [];
      list.push(product);
      byCategory.set(product.categoryId, list);
    }

    const groups: MenuCategoryGroup[] = [];
    for (const category of catalog.categories) {
      const list = byCategory.get(category.id);
      if (list && list.length > 0) {
        groups.push({ id: category.id, name: category.name, products: list });
        byCategory.delete(category.id);
      }
    }

    // Include products whose category was omitted from active category metadata.
    for (const [catId, list] of byCategory.entries()) {
      if (list.length > 0) {
        groups.push({ id: catId, name: catId, products: list });
      }
    }

    if (uncategorized.length > 0) {
      groups.push({ id: 'lainnya', name: 'Lainnya', products: uncategorized });
    }

    return groups;
  }, [catalog]);

  const activeStoreStatus = catalog?.storeStatus ?? storeStatus;
  const activeMemberFlag = Boolean(catalog?.isMemberActive) || isMemberActive;

  return (
    <div>
      <StoreStatusBanner storeStatus={activeStoreStatus} />
      <MemberBanner isMemberActive={activeMemberFlag} />

      <div className="mx-auto max-w-5xl px-4 pt-5 sm:px-6 sm:pt-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text-accent)]">
              <QrCode size={16} weight="bold" aria-hidden="true" />
              <span>Menu Meja Kedai Patawi</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-[var(--color-text-primary)] sm:text-3xl">
              QR Menu Biji Kopi
            </h1>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Pilih ukuran kemasan dan profil gilingan dalam satu ketukan.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-3.5 text-sm font-medium text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
          >
            Katalog Lengkap
          </Link>
        </div>

        {categoryGroups.length > 0 && !isLoading && !error && (
          <nav
            aria-label="Lompat ke kategori menu"
            className="mt-4 flex items-center gap-2 overflow-x-auto pb-1"
          >
            {categoryGroups.map((group) => (
              <a
                key={group.id}
                href={`#kat-${group.id}`}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[var(--ptw-radius-sm)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-3.5 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:border-[var(--color-text-accent)] hover:bg-[var(--color-bg-anchor)] hover:text-[var(--color-text-on-anchor)]"
              >
                <span>{group.name}</span>
                <span className="text-xs font-medium tabular-nums opacity-75">
                  ({group.products.length})
                </span>
              </a>
            ))}
          </nav>
        )}

        <div className="mt-5">
          {isLoading ? (
            <div role="status" aria-label="Memuat menu kedai">
              <p className="sr-only">Memuat menu kedai...</p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div
                    key={index}
                    aria-hidden="true"
                    className="flex items-start gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3"
                  >
                    <div className="h-16 w-16 shrink-0 rounded-[var(--ptw-radius-sm)] bg-[var(--color-border)]/60" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-2/3 rounded bg-[var(--color-border)]/75" />
                      <div className="h-3 w-full rounded bg-[var(--color-border)]/55" />
                      <div className="h-11 w-24 rounded-[var(--ptw-radius-md)] bg-[var(--color-border)]/70" />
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
                  <h2 className="font-display text-lg font-bold text-[var(--color-text-primary)]">
                    Menu belum dapat dimuat
                  </h2>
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
          ) : categoryGroups.length === 0 ? (
            <div className="rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-6 text-center sm:p-8">
              <h2 className="font-display text-xl font-bold text-[var(--color-text-primary)]">
                Menu kedai belum tersedia
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Belum ada varian biji kopi aktif saat ini. Muat ulang untuk
                memeriksa pembaruan stok roastery.
              </p>
              <button
                type="button"
                onClick={handleRetry}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
              >
                <ArrowClockwise size={18} aria-hidden="true" />
                <span>Muat Ulang Menu</span>
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              {categoryGroups.map((group) => (
                <section
                  key={group.id}
                  id={`kat-${group.id}`}
                  aria-labelledby={`heading-kat-${group.id}`}
                  className="scroll-mt-20 space-y-3"
                >
                  <div className="flex items-baseline justify-between border-b border-[var(--color-border)] pb-2">
                    <h2
                      id={`heading-kat-${group.id}`}
                      className="font-display text-xl font-bold text-[var(--color-text-primary)]"
                    >
                      {group.name}
                    </h2>
                    <span className="text-xs font-medium tabular-nums text-[var(--color-text-secondary)]">
                      {group.products.length} pilihan
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {group.products.map((product) => {
                      const activeVariants = product.variants.filter(
                        (v) => v.isActive,
                      );
                      const remainingTotalStock = activeVariants.reduce(
                        (sum, v) =>
                          sum +
                          Math.max(
                            0,
                            v.stock - (variantCartQtyMap.get(v.id) ?? 0),
                          ),
                        0,
                      );

                      return (
                        <QrMenuRow
                          key={product.id}
                          product={product}
                          roastName={
                            product.roastId
                              ? roastNameMap.get(product.roastId) ?? ''
                              : ''
                          }
                          isMemberActive={activeMemberFlag}
                          inCartQty={productCartQtyMap.get(product.id) ?? 0}
                          remainingTotalStock={remainingTotalStock}
                          onSelectProduct={(selected, trigger) =>
                            setSheetState({ product: selected, trigger })
                          }
                        />
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>

      <VariantGrindSheet
        product={sheetState.product}
        isMemberActive={activeMemberFlag}
        triggerElement={sheetState.trigger}
        onClose={() => setSheetState({ product: null, trigger: null })}
      />
    </div>
  );
}
