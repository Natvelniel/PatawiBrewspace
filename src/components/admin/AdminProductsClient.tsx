'use client';

import {
  Archive,
  ArrowClockwise,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  X,
} from '@phosphor-icons/react';
import { useId, useRef, useState } from 'react';
import { extractApiErrorMessage } from '@/components/admin/admin-labels';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';
import { ProductEditorDrawer } from '@/components/admin/ProductEditorDrawer';
import {
  StockAdjustModal,
  type StockAdjustTarget,
} from '@/components/admin/StockAdjustModal';
import { formatGrams, formatRupiah } from '@/lib/format';
import type {
  AdminProductDto,
  AdminProductsResponse,
  ProductDto,
  ProductVariantDto,
} from '@/lib/types/domain';

export interface AdminProductsClientProps {
  initialData: AdminProductsResponse | null;
  initialError?: string | null;
}

const FALLBACK_IMAGE = '/img/placeholder-bean.svg';

function ArchiveConfirmDialog({
  product,
  triggerElement,
  onCaptureOpener,
  onClose,
  onArchived,
}: {
  product: ProductDto;
  triggerElement: HTMLElement | null;
  onCaptureOpener: (opener: HTMLElement | null) => void;
  onClose: () => void;
  onArchived: (productId: string) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogKeyTrap({
    dialogRef,
    initialFocusRef: cancelBtnRef,
    triggerElement,
    onCaptureOpener,
    onClose,
  });

  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const response = await fetch(
        `/api/admin/products/${encodeURIComponent(product.id)}`,
        { method: 'DELETE' },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal mengarsipkan produk.'),
        );
      }
      onArchived(product.id);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal mengarsipkan produk.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overscroll-contain p-0 sm:items-center sm:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Tutup konfirmasi arsipkan"
        onClick={onClose}
        className="fixed inset-0 bg-[var(--color-bg-anchor-deep)]/65"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 w-full rounded-t-[var(--ptw-radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[var(--ptw-shadow-float)] sm:max-w-md sm:rounded-[var(--ptw-radius-lg)] sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <h2
            id={titleId}
            className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]"
          >
            Arsipkan Produk?
          </h2>
          <button
            type="button"
            aria-label="Tutup konfirmasi arsipkan"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/40 bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] hover:bg-[var(--color-border)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Produk <strong className="text-[var(--color-text-primary)]">{product.name}</strong> akan
          disembunyikan dari katalog publik dan QR Menu. Pesanan historis yang
          sudah ada tetap terjaga dan tidak terhapus.
        </p>

        {errorMessage && (
          <p
            role="alert"
            className="mt-3 rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--color-danger)]"
          >
            {errorMessage}
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isDeleting}
            aria-busy={isDeleting}
            onClick={() => void handleConfirm()}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-danger)] px-4 py-2 text-sm font-semibold text-[var(--ptw-ivory-50)] hover:opacity-95"
          >
            {isDeleting ? 'Mengarsipkan...' : 'Ya, Arsipkan Produk'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminProductsClient({
  initialData,
  initialError = null,
}: AdminProductsClientProps) {
  const [data, setData] = useState<AdminProductsResponse | null>(initialData);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [isLoading, setIsLoading] = useState(false);
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const [editorState, setEditorState] = useState<{
    open: boolean;
    product: ProductDto | null;
    triggerElement: HTMLElement | null;
  }>({ open: false, product: null, triggerElement: null });

  const [stockTarget, setStockTarget] = useState<{
    target: StockAdjustTarget;
    triggerElement: HTMLElement | null;
  } | null>(null);

  const [archiveTarget, setArchiveTarget] = useState<{
    product: ProductDto;
    triggerElement: HTMLElement | null;
  } | null>(null);

  const fetchSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const captureArchiveOpener = useDialogFocusRestore(
    archiveTarget !== null,
    archiveTarget?.triggerElement ?? null,
  );

  const fetchProducts = async (withDeleted: boolean) => {
    const seq = ++fetchSeqRef.current;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const qs = withDeleted ? '?includeDeleted=true' : '';
      const response = await fetch(`/api/admin/products${qs}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => ({}))) as
        | AdminProductsResponse
        | { error?: string };
      if (seq !== fetchSeqRef.current) return;
      if (!response.ok || !('products' in payload)) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memuat daftar produk.'),
        );
      }
      setData(payload);
    } catch (err) {
      if (
        seq !== fetchSeqRef.current ||
        (err instanceof Error && err.name === 'AbortError')
      ) {
        return;
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat daftar produk.',
      );
    } finally {
      if (seq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  const categoryNameById = new Map(
    (data?.categories ?? []).map((c) => [c.id, c.name]),
  );
  const roastNameById = new Map(
    (data?.roastLevels ?? []).map((r) => [r.id, r.name]),
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleProducts = (data?.products ?? []).filter((product) => {
    if (!normalizedQuery) return true;
    const inName = product.name.toLowerCase().includes(normalizedQuery);
    const inSku = product.variants.some((v) =>
      v.sku.toLowerCase().includes(normalizedQuery),
    );
    return inName || inSku;
  });

  const handleSavedProduct = (saved: ProductDto, mode: 'create' | 'edit') => {
    const normalized: AdminProductDto = {
      ...saved,
      deletedAt: saved.deletedAt ?? null,
    };
    setData((prev) => {
      if (!prev) return prev;
      const nextProducts =
        mode === 'create'
          ? [...prev.products, normalized].sort((a, b) =>
              a.name.localeCompare(b.name),
            )
          : prev.products.map((p) => (p.id === normalized.id ? normalized : p));
      return { ...prev, products: nextProducts };
    });
  };

  const handleAdjustedStock = (result: { variant: ProductVariantDto }) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        products: prev.products.map((p) =>
          p.id === result.variant.productId
            ? {
                ...p,
                variants: p.variants.map((v) =>
                  v.id === result.variant.id ? result.variant : v,
                ),
              }
            : p,
        ),
      };
    });
  };

  const handleArchived = (productId: string) => {
    if (includeDeleted) {
      void fetchProducts(true);
      return;
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            products: prev.products.filter((p) => p.id !== productId),
          }
        : prev,
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-strong)] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-text-accent)]">
            Katalog &amp; Gudang
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-[28px]">
            Produk, Harga &amp; Stok
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Kelola metadata dan harga varian secara terpisah dari mutasi stok
            agar checkout serentak tetap aman.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void fetchProducts(includeDeleted)}
            className="ptw-btn-surface inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] px-3.5 py-2 text-sm font-semibold text-[var(--color-text-primary)]"
          >
            <ArrowClockwise size={16} aria-hidden="true" />
            <span>Muat Ulang</span>
          </button>

          <button
            type="button"
            disabled={!data}
            onClick={(event) =>
              setEditorState({
                open: true,
                product: null,
                triggerElement: event.currentTarget,
              })
            }
            className="ptw-btn-terracotta inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] px-4 py-2 text-sm font-semibold"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span>Tambah Produk</span>
          </button>
        </div>
      </div>

      <section
        aria-label="Filter produk"
        className="ptw-admin-panel flex flex-wrap items-end justify-between gap-4 rounded-[var(--ptw-radius-lg)] p-4"
      >
        <div className="min-w-0 flex-1 space-y-1 sm:max-w-sm">
          <label
            htmlFor="products-search"
            className="block text-xs font-semibold text-[var(--color-text-primary)]"
          >
            Cari Produk atau SKU
          </label>
          <div className="relative">
            <MagnifyingGlass
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)]"
            />
            <input
              id="products-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nama biji kopi atau SKU..."
              className="ptw-admin-input min-h-[44px] w-full rounded-[var(--ptw-radius-md)] py-2 pl-9 pr-3 text-sm text-[var(--color-text-primary)]"
            />
          </div>
        </div>

        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
          <input
            type="checkbox"
            checked={includeDeleted}
            onChange={(e) => {
              const checked = e.target.checked;
              setIncludeDeleted(checked);
              void fetchProducts(checked);
            }}
            className="h-4 w-4 accent-[var(--color-text-primary)]"
          />
          <span>Tampilkan produk yang diarsipkan</span>
        </label>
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
            onClick={() => void fetchProducts(includeDeleted)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-canvas)]"
          >
            <ArrowClockwise size={14} aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {isLoading ? (
        <div role="status" aria-label="Memuat produk" className="space-y-4">
          <span className="sr-only">Memuat produk...</span>
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-44 motion-safe:animate-pulse rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)]"
            />
          ))}
        </div>
      ) : visibleProducts.length === 0 && !errorMessage ? (
        <section className="rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-8 text-center">
          <h2 className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]">
            {normalizedQuery
              ? 'Tidak ada produk yang cocok'
              : 'Belum ada produk terdaftar'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--color-text-secondary)]">
            {normalizedQuery
              ? 'Periksa ejaan nama atau SKU, atau bersihkan kolom pencarian.'
              : 'Tambahkan produk biji kopi baru beserta varian kemasan dan harganya.'}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {normalizedQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
              >
                Reset Pencarian
              </button>
            ) : (
              <button
                type="button"
                onClick={(event) =>
                  setEditorState({
                    open: true,
                    product: null,
                    triggerElement: event.currentTarget,
                  })
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-white"
              >
                <Plus size={16} weight="bold" aria-hidden="true" />
                <span>Tambah Produk</span>
              </button>
            )}
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {visibleProducts.map((product) => {
            const isArchived = product.deletedAt != null;
            const imageFailKey = `${product.id}:${product.imageUrl}`;
            const imgSrc =
              product.imageUrl && !failedImages[imageFailKey]
                ? product.imageUrl
                : FALLBACK_IMAGE;
            const categoryLabel = product.categoryId
              ? (categoryNameById.get(product.categoryId) ?? product.categoryId)
              : '-';
            const roastLabel = product.roastId
              ? (roastNameById.get(product.roastId) ?? product.roastId)
              : '-';

            return (
              <article
                key={product.id}
                className={`ptw-admin-card ptw-admin-card-interactive space-y-4 rounded-[var(--ptw-radius-lg)] border-l-[4px] p-4 sm:p-5 ${
                  isArchived
                    ? 'border-l-[var(--color-warning)] opacity-90'
                    : product.isActive
                      ? 'border-l-[var(--color-success)]'
                      : 'border-l-[var(--color-danger)]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-4">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <img
                      src={imgSrc}
                      alt={product.name}
                      width={60}
                      height={60}
                      onError={() =>
                        setFailedImages((prev) => ({
                          ...prev,
                          [imageFailKey]: true,
                        }))
                      }
                      className="ptw-img-frame h-[60px] w-[60px] shrink-0 rounded-[12px] bg-[var(--color-bg-canvas)] object-cover"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]">
                          {product.name}
                        </h2>
                        <span
                          className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                            product.isActive
                              ? 'bg-[var(--color-success-bg)] text-[var(--color-success)] ring-[var(--color-success)]/25'
                              : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)] ring-[var(--color-danger)]/25'
                          }`}
                        >
                          {product.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                        {isArchived && (
                          <span className="inline-flex items-center rounded-[var(--ptw-radius-sm)] bg-[var(--color-warning-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-warning)] ring-1 ring-inset ring-[var(--color-warning)]/25">
                            Diarsipkan
                          </span>
                        )}
                        <span className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-oat)] px-2 py-0.5 font-mono text-xs tabular-nums text-[var(--color-text-secondary)]">
                          v{product.version}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[var(--color-text-secondary)]">
                        {categoryLabel} · {roastLabel} ·{' '}
                        <span className="font-mono">{product.id}</span>
                      </p>
                      {product.tastingNotes && (
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {product.tastingNotes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Edit ${product.name}`}
                      onClick={(event) =>
                        setEditorState({
                          open: true,
                          product,
                          triggerElement: event.currentTarget,
                        })
                      }
                      className="ptw-btn-surface inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] px-3.5 py-2 text-xs font-semibold text-[var(--color-text-primary)]"
                    >
                      <PencilSimple size={15} aria-hidden="true" />
                      <span>Edit Metadata</span>
                    </button>

                    {!isArchived && (
                      <button
                        type="button"
                        aria-label={`Arsipkan ${product.name}`}
                        onClick={(event) =>
                          setArchiveTarget({
                            product,
                            triggerElement: event.currentTarget,
                          })
                        }
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/35 bg-[var(--color-bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--color-danger)] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_3px_rgba(32,19,12,0.06)] transition-colors hover:bg-[var(--color-danger-bg)]"
                      >
                        <Archive size={15} aria-hidden="true" />
                        <span>Arsipkan</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[var(--color-text-secondary)]">
                    Varian &amp; Inventaris ({product.variants.length})
                  </p>
                  <ul className="ptw-admin-well divide-y divide-[var(--color-border)]/80 overflow-hidden rounded-[var(--ptw-radius-md)]">
                    {product.variants.map((variant) => (
                      <li
                        key={variant.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-white/45"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold tabular-nums text-[var(--color-text-primary)]">
                              {formatGrams(variant.sizeGrams)}
                            </span>
                            <span className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-surface)] px-2 py-0.5 font-mono text-xs tabular-nums text-[var(--color-text-secondary)] ring-1 ring-inset ring-[var(--color-border)]">
                              {variant.sku}
                            </span>
                            {!variant.isActive && (
                              <span className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-danger-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--color-danger)] ring-1 ring-inset ring-[var(--color-danger)]/25">
                                Nonaktif
                              </span>
                            )}
                          </div>
                          <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                            Regular: <strong className="text-[var(--color-text-primary)]">{formatRupiah(variant.priceRegular)}</strong>{' '}
                            · Member: <strong className="text-[var(--color-text-accent)]">{formatRupiah(variant.priceMember)}</strong>{' '}
                            · Berat kirim: {formatGrams(variant.weightGrams)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <span
                            className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2.5 py-1 text-xs font-bold tabular-nums ring-1 ring-inset ${
                              variant.stock <= 0
                                ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)] ring-[var(--color-danger)]/25'
                                : variant.stock <= 5
                                  ? 'bg-[var(--color-warning-bg)] text-[var(--color-warning)] ring-[var(--color-warning)]/25'
                                  : 'bg-[var(--color-success-bg)] text-[var(--color-success)] ring-[var(--color-success)]/25'
                            }`}
                          >
                            Stok: {variant.stock}
                          </span>

                          <button
                            type="button"
                            aria-label={`Adjust Stok ${product.name} ${formatGrams(variant.sizeGrams)}`}
                            onClick={(event) =>
                              setStockTarget({
                                target: {
                                  variantId: variant.id,
                                  productName: product.name,
                                  sku: variant.sku,
                                  sizeGrams: variant.sizeGrams,
                                  currentStock: variant.stock,
                                },
                                triggerElement: event.currentTarget,
                              })
                            }
                            className="ptw-btn-espresso inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] px-3.5 py-2 text-xs font-semibold"
                          >
                            Adjust Stok (+/-)
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ProductEditorDrawer
        open={editorState.open}
        product={editorState.product}
        categories={data?.categories ?? []}
        roastLevels={data?.roastLevels ?? []}
        triggerElement={editorState.triggerElement}
        onClose={() =>
          setEditorState((prev) => ({ ...prev, open: false }))
        }
        onSaved={handleSavedProduct}
        onReloadRequested={() => void fetchProducts(includeDeleted)}
      />

      <StockAdjustModal
        target={stockTarget?.target ?? null}
        triggerElement={stockTarget?.triggerElement ?? null}
        onClose={() => setStockTarget(null)}
        onAdjusted={handleAdjustedStock}
      />

      {archiveTarget && (
        <ArchiveConfirmDialog
          key={archiveTarget.product.id}
          product={archiveTarget.product}
          triggerElement={archiveTarget.triggerElement}
          onCaptureOpener={captureArchiveOpener}
          onClose={() => setArchiveTarget(null)}
          onArchived={handleArchived}
        />
      )}
    </div>
  );
}
