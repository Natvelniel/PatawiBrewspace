'use client';

import React from 'react';
import { Heart, Plus } from '@phosphor-icons/react';
import type { BrewCoffeeProduct } from '@/context/BrewSpaceProvider';

const KEEP_UPPERCASE = new Set(['B2B', 'V60', 'ID', 'KG']);

export function formatProductDisplayName(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return rawName;
  // Convert shouting ALL-CAPS database titles into refined editorial title case.
  if (trimmed !== trimmed.toUpperCase()) return trimmed;
  return trimmed
    .split(/\s+/)
    .map((word) => {
      if (KEEP_UPPERCASE.has(word) || /\d/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

interface ProductGridCardProps {
  product: BrewCoffeeProduct;
  isFavorite: boolean;
  isPopped: boolean;
  isMemberActive: boolean;
  onSelect: (product: BrewCoffeeProduct) => void;
  onToggleFavorite: (productId: string) => void;
}

export const ProductGridCard: React.FC<ProductGridCardProps> = ({
  product,
  isFavorite,
  isPopped,
  isMemberActive,
  onSelect,
  onToggleFavorite,
}) => {
  const activeVariants = (product.variants ?? []).filter((v) => v.isActive);
  const baseVariant =
    activeVariants.find((v) => v.sizeGrams === 200) ?? activeVariants[0];
  const totalStock = activeVariants.reduce((sum, v) => sum + v.stock, 0);
  const hasStock = totalStock > 0;

  const displayName = formatProductDisplayName(product.name);
  const isMediumDark = product.roastLevel === 'Medium-Dark';

  const weightLabels = Array.from(
    new Set(
      activeVariants
        .sort((a, b) => a.sizeGrams - b.sizeGrams)
        .map((v) =>
          v.sizeGrams >= 1000 ? `${v.sizeGrams / 1000}kg` : `${v.sizeGrams}g`,
        ),
    ),
  ).join(' · ');

  const displayPrice = baseVariant
    ? isMemberActive
      ? baseVariant.priceMember
      : baseVariant.priceRegular
    : product.basePrice;
  const regularPrice = baseVariant ? baseVariant.priceRegular : product.basePrice;
  const showMemberDiscount =
    isMemberActive && baseVariant && baseVariant.priceMember < baseVariant.priceRegular;

  return (
    <article className="ptw-surface-card ptw-surface-card-interactive rounded-[24px] p-3.5 flex flex-col h-full">
      <button
        type="button"
        onClick={() => onSelect(product)}
        className="text-left flex flex-col flex-1 group"
        aria-label={`Lihat detail ${displayName}`}
      >
        {/* 1:1 studio photo frame — top logo stays 100% clear */}
        <div className="relative aspect-square w-full rounded-[14px] overflow-hidden bg-[var(--color-bg-oat)] ptw-img-frame shrink-0">
          <img
            src={product.image}
            alt={`Kemasan ${displayName}`}
            width={400}
            height={400}
            loading="lazy"
            onError={(e) => {
              e.currentTarget.src = '/img/placeholder-bean.svg';
            }}
            className="w-full h-full object-cover ptw-photo-warm group-hover:scale-[1.04] transition-transform duration-300 ease-out"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#1F120B]/22 to-transparent"
          />
        </div>

        {/* Metadata row below photo */}
        <div className="mt-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${
                isMediumDark
                  ? 'bg-[var(--ptw-espresso-900)] text-[var(--ptw-gold-200)]'
                  : 'bg-[var(--color-bg-oat)] text-[var(--ptw-espresso-900)] border border-[var(--color-border-strong)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${
                  isMediumDark
                    ? 'bg-[var(--ptw-crema-300)]'
                    : 'bg-[var(--ptw-terracotta-700)]'
                }`}
              />
              {product.roastLevel}
            </span>
            {!hasStock ? (
              <span className="inline-flex items-center rounded-full bg-[var(--color-danger-bg)] text-[var(--color-danger)] px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap">
                Habis
              </span>
            ) : totalStock <= 5 ? (
              <span className="inline-flex items-center rounded-full bg-[var(--color-warning-bg)] text-[var(--color-warning)] px-2.5 py-0.5 text-xs font-semibold tabular-nums whitespace-nowrap">
                Sisa {totalStock}
              </span>
            ) : null}
          </div>
          <span className="text-xs font-semibold text-[var(--color-text-muted)] truncate tabular-nums">
            {weightLabels || product.baseWeightLabel}
          </span>
        </div>

        <h4 className="font-serif text-[19px] font-bold text-[var(--color-text-primary)] tracking-[-0.01em] leading-snug mt-2.5 group-hover:text-[var(--color-text-accent)] transition-colors">
          {displayName}
        </h4>

        {product.flavorNotes.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {product.flavorNotes.slice(0, 3).map((note) => (
              <span
                key={note}
                className="inline-flex items-center rounded-md bg-[var(--color-bg-soft)] border border-[var(--color-border)] px-2 py-0.5 text-xs font-medium text-[var(--color-text-secondary)]"
              >
                {note}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--color-text-secondary)] mt-1.5 leading-relaxed line-clamp-2">
            {product.subtitle}
          </p>
        )}

        <p className="text-xs text-[var(--color-text-muted)] mt-2.5">
          {product.process} · {product.region}
        </p>
      </button>

      {/* Footer row: Recessed price balance + Favorite + Terracotta primary CTA */}
      <div className="mt-3.5 pt-3 border-t border-[var(--color-border)] flex items-end justify-between gap-2">
        <div className="min-w-0">
          {showMemberDiscount ? (
            <>
              <span className="block text-xs text-[var(--color-text-muted)] line-through tabular-nums leading-tight">
                Rp {regularPrice.toLocaleString('id-ID')}
              </span>
              <span className="block text-[17px] font-bold text-[var(--color-text-accent)] tabular-nums leading-tight">
                Rp {displayPrice.toLocaleString('id-ID')}
              </span>
              <span className="inline-block text-xs font-semibold text-[var(--color-success)] mt-0.5">
                Harga Member
              </span>
            </>
          ) : (
            <>
              <span className="block text-xs font-medium text-[var(--color-text-muted)] leading-tight">
                Mulai {product.baseWeightLabel}
              </span>
              <span className="block text-[17px] font-bold text-[var(--color-text-primary)] tabular-nums leading-tight mt-0.5">
                Rp {displayPrice.toLocaleString('id-ID')}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleFavorite(product.id)}
            aria-label={
              isFavorite
                ? `Hapus ${displayName} dari favorit`
                : `Simpan ${displayName} ke favorit`
            }
            aria-pressed={isFavorite}
            className={`min-w-[44px] min-h-[44px] rounded-full ptw-btn-surface flex items-center justify-center ${
              isPopped ? 'ptw-heart-pop' : ''
            }`}
          >
            <Heart
              size={18}
              weight={isFavorite ? 'fill' : 'regular'}
              className={
                isFavorite
                  ? 'text-[var(--color-danger)]'
                  : 'text-[var(--color-text-secondary)]'
              }
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => onSelect(product)}
            disabled={!hasStock}
            className="min-h-[44px] px-4 rounded-full ptw-btn-terracotta text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {hasStock ? (
              <>
                <Plus size={14} weight="bold" aria-hidden="true" />
                <span>Pilih</span>
              </>
            ) : (
              <span>Habis</span>
            )}
          </button>
        </div>
      </div>
    </article>
  );
};
