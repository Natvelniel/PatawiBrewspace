'use client';

import { useState } from 'react';
import { formatGrams, formatRupiah } from '@/lib/format';
import type { ProductDto } from '@/lib/types/domain';

interface ProductCardProps {
  product: ProductDto;
  categoryName: string;
  roastName: string;
  isMemberActive: boolean;
  inCartQty: number;
  onSelectProduct: (product: ProductDto, triggerElement: HTMLElement) => void;
}

const FALLBACK_IMAGE = '/img/placeholder-bean.svg';

export function ProductCard({
  product,
  categoryName,
  roastName,
  isMemberActive,
  inCartQty,
  onSelectProduct,
}: ProductCardProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const imgSrc =
    product.imageUrl && product.imageUrl !== failedImageUrl
      ? product.imageUrl
      : FALLBACK_IMAGE;

  const activeVariants = product.variants.filter((v) => v.isActive);
  const availableVariants = activeVariants.filter((v) => v.stock > 0);
  const totalStock = activeVariants.reduce((sum, v) => sum + Math.max(0, v.stock), 0);
  const hasAnyStock = availableVariants.length > 0;

  const referenceVariants = availableVariants.length > 0 ? availableVariants : activeVariants;
  const startingRegular =
    referenceVariants.length > 0
      ? Math.min(...referenceVariants.map((v) => v.priceRegular))
      : 0;
  const startingMember =
    referenceVariants.length > 0
      ? Math.min(...referenceVariants.map((v) => v.priceMember))
      : 0;

  const sizeList = activeVariants.map((v) => formatGrams(v.sizeGrams)).join(', ');
  const metadataLine = [categoryName, roastName].filter(Boolean).join(' | ');

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)]">
      <div className="relative aspect-square w-full overflow-hidden bg-[var(--color-bg-canvas)]">
        <img
          src={imgSrc}
          alt={product.name}
          width={400}
          height={400}
          loading="lazy"
          onError={() => {
            if (product.imageUrl && imgSrc !== FALLBACK_IMAGE) {
              setFailedImageUrl(product.imageUrl);
            }
          }}
          className="h-full w-full object-cover"
        />
        {!hasAnyStock ? (
          <span className="absolute bottom-2.5 left-2.5 rounded-[var(--ptw-radius-sm)] bg-[var(--color-danger-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--color-danger)]">
            Habis
          </span>
        ) : totalStock <= 5 ? (
          <span className="absolute bottom-2.5 left-2.5 rounded-[var(--ptw-radius-sm)] bg-[var(--color-warning-bg)] px-2.5 py-1 text-xs font-semibold tabular-nums text-[var(--color-warning)]">
            Sisa {totalStock}
          </span>
        ) : null}

        {inCartQty > 0 && (
          <span className="absolute bottom-2.5 right-2.5 rounded-[var(--ptw-radius-sm)] bg-[var(--color-success-bg)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--color-success)]">
            {inCartQty} di keranjang
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-3.5 sm:p-4">
        <div className="space-y-1.5">
          {metadataLine && (
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">
              {metadataLine}
            </p>
          )}
          <h3 className="font-display text-lg font-bold leading-snug text-[var(--color-text-primary)]">
            {product.name}
          </h3>
          <p className="line-clamp-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {product.tastingNotes || product.description}
          </p>
          {sizeList && (
            <p className="text-xs font-medium tabular-nums text-[var(--color-text-secondary)]">
              Ukuran: {sizeList}
            </p>
          )}
        </div>

        <div className="space-y-3 border-t border-[var(--color-border)] pt-3">
          <div>
            {isMemberActive ? (
              <div className="space-y-0.5">
                <p className="text-xs tabular-nums text-[var(--color-text-secondary)] line-through">
                  {formatRupiah(startingRegular)}
                </p>
                <p className="text-base font-bold tabular-nums text-[var(--color-text-accent)]">
                  Mulai {formatRupiah(startingMember)}
                </p>
                <p className="text-xs font-semibold text-[var(--color-text-accent)]">
                  Harga Member B2B
                </p>
              </div>
            ) : (
              <div className="space-y-0.5">
                <p className="text-base font-bold tabular-nums text-[var(--color-text-primary)]">
                  Mulai {formatRupiah(startingRegular)}
                </p>
                {startingMember < startingRegular && (
                  <p className="text-xs font-medium text-[var(--color-text-accent)]">
                    Tersedia harga Member B2B
                  </p>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!hasAnyStock}
            onClick={(event) => onSelectProduct(product, event.currentTarget)}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-3 py-2 text-center text-xs font-semibold leading-tight text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)] sm:text-sm"
          >
            {hasAnyStock ? 'Pilih Ukuran & Gilingan' : 'Stok Habis'}
          </button>
        </div>
      </div>
    </article>
  );
}
