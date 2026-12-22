'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Coffee,
  Minus,
  Plus,
  ShoppingBag,
  X,
} from '@phosphor-icons/react';
import { formatProductDisplayName } from './ProductGridCard';
import {
  useBrewSpace,
  type BrewCoffeeProduct,
  type BrewGrindProfile,
  type BrewPackageWeight,
} from '@/context/BrewSpaceProvider';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';

function gramsToPackageWeight(grams: number): BrewPackageWeight | null {
  if (grams === 200) return '200g';
  if (grams === 500) return '500g';
  if (grams === 1000) return '1kg';
  return null;
}

function weightToGrams(w: BrewPackageWeight): number {
  return w === '1kg' ? 1000 : w === '500g' ? 500 : 200;
}

function getAvailableWeights(
  variants: { sizeGrams: number; isActive: boolean }[],
): BrewPackageWeight[] {
  const seen = new Set<BrewPackageWeight>();
  return [...variants]
    .filter((v) => v.isActive)
    .sort((a, b) => a.sizeGrams - b.sizeGrams)
    .map((v) => gramsToPackageWeight(v.sizeGrams))
    .filter((w): w is BrewPackageWeight => {
      if (!w || seen.has(w)) return false;
      seen.add(w);
      return true;
    });
}

function scoreLabelToPercent(raw: string): number {
  const s = raw.toLowerCase().trim();
  const numMatch = s.match(/(\d+(?:\.\d+)?)/);
  if (numMatch && !s.includes('sedang') && !s.includes('medium')) {
    const val = Number(numMatch[1]);
    if (val <= 10) return Math.min(95, Math.max(25, Math.round(val * 10)));
    if (val <= 100) return Math.min(95, Math.max(25, Math.round(val)));
  }
  if (s.includes('sangat') || s.includes('intense') || s.includes('rich')) return 90;
  if (
    s.includes('sedang-tinggi') ||
    s.includes('medium-high') ||
    s.includes('bright') ||
    s.includes('cerah')
  ) {
    return 78;
  }
  if (
    s.includes('tinggi') ||
    s.includes('high') ||
    s.includes('pekat') ||
    s.includes('tebal') ||
    s.includes('full')
  ) {
    return 84;
  }
  if (s.includes('manis') || s.includes('sweet') || s.includes('creamy')) return 82;
  if (
    s.includes('sedang') ||
    s.includes('medium') ||
    s.includes('seimbang') ||
    s.includes('balanced')
  ) {
    return 64;
  }
  if (
    s.includes('ringan') ||
    s.includes('rendah') ||
    s.includes('low') ||
    s.includes('lembut') ||
    s.includes('clean')
  ) {
    return 48;
  }
  return 68;
}

const ProductDetailModalContent: React.FC<{
  product: BrewCoffeeProduct;
  onClose: () => void;
}> = ({ product, onClose }) => {
  const {
    addToCart,
    isMemberActive,
    getVariantQtyInCart,
    setShowGrindGuide,
    storeStatus,
    currentUser,
  } = useBrewSpace();
  const isStoreClosed = storeStatus !== null && !storeStatus.is_open;
  const preferredGrind: BrewGrindProfile = (() => {
    switch (currentUser?.defaultGrind) {
      case 'Giling Kasar':
        return 'coarse';
      case 'Giling Medium':
        return 'medium';
      case 'Giling Halus':
        return 'fine';
      default:
        return 'whole';
    }
  })();

  const availableWeights = useMemo(
    () => getAvailableWeights(product.variants),
    [product.variants],
  );
  const weightOptions: BrewPackageWeight[] =
    availableWeights.length > 0 ? availableWeights : ['200g'];

  const firstInStockWeight = useMemo(() => {
    for (const w of weightOptions) {
      const targetGrams = weightToGrams(w);
      const variant = product.variants.find(
        (v) => v.sizeGrams === targetGrams && v.isActive,
      );
      if (variant && variant.stock - getVariantQtyInCart(variant.id) > 0) {
        return w;
      }
    }
    return weightOptions[0];
  }, [weightOptions, product.variants, getVariantQtyInCart]);

  const [selectedWeight, setSelectedWeight] =
    useState<BrewPackageWeight>(firstInStockWeight);
  const [selectedGrind, setSelectedGrind] =
    useState<BrewGrindProfile>(preferredGrind);
  const grindTouchedRef = useRef(false);

  useEffect(() => {
    if (!grindTouchedRef.current && currentUser?.defaultGrind) {
      setSelectedGrind(preferredGrind);
    }
  }, [currentUser?.defaultGrind, preferredGrind]);
  const [quantity, setQuantity] = useState(1);
  const [customNotes, setCustomNotes] = useState('');

  const dialogRef = useRef<HTMLDivElement>(null);
  const captureOpener = useDialogFocusRestore(true);

  useDialogKeyTrap({
    dialogRef,
    onCaptureOpener: captureOpener,
    onClose,
  });

  const effectiveWeight = weightOptions.includes(selectedWeight)
    ? selectedWeight
    : weightOptions[0];

  const getVariantForWeight = (w: BrewPackageWeight) => {
    const targetGrams = weightToGrams(w);
    return product.variants.find(
      (v) => v.sizeGrams === targetGrams && v.isActive,
    );
  };

  const getPriceForWeight = (w: BrewPackageWeight): number => {
    const matched = getVariantForWeight(w);
    if (matched) {
      return isMemberActive ? matched.priceMember : matched.priceRegular;
    }
    return product.basePrice;
  };

  const baseWeight = weightOptions[0];
  const baseUnitPrice = getPriceForWeight(baseWeight) / weightToGrams(baseWeight);

  const selectedVariant = getVariantForWeight(effectiveWeight);
  const variantStock = selectedVariant?.stock ?? 0;
  const alreadyInCart = selectedVariant
    ? getVariantQtyInCart(selectedVariant.id)
    : 0;
  const remainingStock = Math.max(0, variantStock - alreadyInCart);
  const effectiveQty = remainingStock > 0 ? Math.min(quantity, remainingStock) : 0;

  const calculatedUnitPrice = getPriceForWeight(effectiveWeight);
  const subtotal = calculatedUnitPrice * (effectiveQty || 1);

  const acidityPct = scoreLabelToPercent(product.scores.acidity);
  const bodyPct = scoreLabelToPercent(product.scores.body);
  const sweetnessPct = scoreLabelToPercent(product.scores.sweetness);

  const grindOptions: {
    id: BrewGrindProfile;
    label: string;
    desc: string;
    recommended?: boolean;
  }[] = [
    {
      id: 'whole',
      label: 'Biji Utuh (Whole Bean)',
      desc: 'Kesegaran maksimal, giling mandiri sebelum seduh.',
      recommended: true,
    },
    {
      id: 'coarse',
      label: 'Giling Kasar (Coarse)',
      desc: 'Cocok untuk French Press, Cold Brew, dan Cupping.',
    },
    {
      id: 'medium',
      label: 'Giling Sedang (Medium)',
      desc: 'Cocok untuk V60 Pour Over, Kalita Wave, AeroPress, Clever.',
    },
    {
      id: 'fine',
      label: 'Giling Halus (Fine)',
      desc: 'Cocok untuk Mesin Espresso, Moka Pot, dan Tubruk.',
    },
  ];

  const handleAddToCart = () => {
    if (remainingStock <= 0) return;
    addToCart(
      product,
      effectiveWeight,
      selectedGrind,
      Math.max(1, effectiveQty),
      customNotes.trim() || undefined,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#160C07]/65 overscroll-contain p-0 md:p-6 ptw-backdrop-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ptw-product-modal-title-desktop ptw-product-modal-title"
        className="w-full max-w-[480px] md:max-w-[780px] bg-[var(--color-bg-soft)] rounded-t-[28px] md:rounded-[28px] max-h-[90dvh] flex flex-col overflow-hidden ptw-surface-modal font-sans touch-auto ptw-sheet-in md:ptw-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center md:hidden shrink-0 bg-white">
          <div className="w-12 h-1 bg-[var(--color-border-strong)] rounded-full" />
        </div>

        {/* Mobile Compact Header */}
        <div className="p-4 flex md:hidden items-start gap-3 border-b border-[var(--color-border)] bg-white shrink-0">
          <div className="w-16 h-16 aspect-square rounded-[12px] overflow-hidden bg-[var(--color-bg-soft)] shrink-0 ptw-img-frame">
            <img
              src={product.image}
              alt={`Kemasan ${product.name}`}
              width={64}
              height={64}
              onError={(e) => {
                e.currentTarget.src = '/img/placeholder-bean.svg';
              }}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-muted)] flex-wrap">
              <span>{product.region}</span>
              <span aria-hidden="true">·</span>
              <span className="px-2 py-0.5 bg-[var(--color-bg-oat)] text-[var(--color-text-primary)] rounded-md">
                {product.roastLevel}
              </span>
            </div>
            <h2
              id="ptw-product-modal-title"
              className="font-serif text-lg font-bold text-[var(--color-text-primary)] leading-tight mt-1"
            >
              {product.name}
            </h2>
            <p className="text-sm font-bold text-[var(--color-text-primary)] tabular-nums mt-1">
              Rp {calculatedUnitPrice.toLocaleString('id-ID')}{' '}
              <span className="text-xs font-normal text-[var(--color-text-muted)]">
                /{effectiveWeight}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail produk"
            className="min-w-[44px] min-h-[44px] rounded-full ptw-btn-surface flex items-center justify-center shrink-0"
          >
            <X size={16} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 overflow-hidden">
          {/* Desktop Left Photo Pane */}
          <div className="hidden md:flex md:col-span-5 flex-col p-5 bg-white border-r border-[var(--color-border)] overflow-y-auto overscroll-contain space-y-4">
            <div className="aspect-square w-full rounded-[16px] overflow-hidden bg-[var(--color-bg-oat)] ptw-img-frame shrink-0">
              <img
                src={product.image}
                alt={`Kemasan ${formatProductDisplayName(product.name)}`}
                width={420}
                height={420}
                onError={(e) => {
                  e.currentTarget.src = '/img/placeholder-bean.svg';
                }}
                className="w-full h-full object-cover ptw-photo-warm"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)] text-xs font-semibold">
                  {product.roastLevel}
                </span>
                <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[var(--color-bg-oat)] text-[var(--color-text-primary)] text-xs font-semibold">
                  {product.process}
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                {product.region} · {product.altitude}
              </p>
              {product.flavorNotes.length > 0 && (
                <div className="pt-1 flex flex-wrap gap-1.5">
                  {product.flavorNotes.map((note) => (
                    <span
                      key={note}
                      className="px-2.5 py-1 rounded-full bg-[var(--color-bg-soft)] border border-[var(--color-border)] text-xs font-medium text-[var(--color-text-primary)]"
                    >
                      {note}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Config Column */}
          <div className="flex-1 min-h-0 md:col-span-7 flex flex-col overflow-hidden">
            {/* Desktop Header */}
            <div className="hidden md:flex items-start justify-between gap-3 px-6 py-4 bg-white border-b border-[var(--color-border)] shrink-0">
              <div>
                <p className="text-xs font-semibold text-[var(--color-text-muted)]">
                  {product.region} · {product.altitude}
                </p>
                <h2
                  id="ptw-product-modal-title-desktop"
                  className="font-serif lining-nums text-2xl font-bold text-[var(--color-text-primary)] tracking-[-0.01em] leading-tight mt-0.5"
                >
                  {formatProductDisplayName(product.name)}
                </h2>
                <div className="flex items-baseline gap-2 mt-1 flex-wrap">
                  <span className="text-lg font-bold text-[var(--color-text-primary)] tabular-nums">
                    Rp {calculatedUnitPrice.toLocaleString('id-ID')}
                  </span>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    /{effectiveWeight}
                  </span>
                  {isMemberActive &&
                    selectedVariant &&
                    selectedVariant.priceMember < selectedVariant.priceRegular && (
                      <span className="px-2 py-0.5 rounded-md bg-[var(--color-success-bg)] text-[var(--color-success)] text-xs font-semibold">
                        Harga Member
                      </span>
                    )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup detail produk"
                className="min-w-[44px] min-h-[44px] rounded-full ptw-btn-surface flex items-center justify-center shrink-0"
              >
                <X size={16} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
              {/* Flavor Profile Box — aligned bars, instant proportional width */}
              <div className="ptw-surface-card rounded-[16px] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-accent)]">
                    Karakter Rasa
                  </h3>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {product.roastDate}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Keasaman', value: product.scores.acidity, pct: acidityPct, bar: 'bg-[var(--color-accent)]' },
                    { label: 'Ketebalan', value: product.scores.body, pct: bodyPct, bar: 'bg-[var(--color-bg-anchor)]' },
                    { label: 'Manis', value: product.scores.sweetness, pct: sweetnessPct, bar: 'bg-[var(--ptw-copper-700)]' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="bg-[var(--color-bg-soft)] p-2.5 rounded-[10px] border border-[var(--color-border)] flex flex-col justify-between gap-2"
                    >
                      <div>
                        <span className="block text-xs font-medium text-[var(--color-text-muted)]">
                          {item.label}
                        </span>
                        <span className="block text-xs font-bold text-[var(--color-text-primary)] leading-snug mt-0.5">
                          {item.value}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[var(--color-bg-oat)] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${item.bar}`}
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {product.description && (
                  <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                    {product.description}
                  </p>
                )}
              </div>

              {/* Weight Variant Selector */}
              <fieldset className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <legend className="text-sm font-bold text-[var(--color-text-primary)]">
                    Pilih Berat Kemasan
                  </legend>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    Zipper + Valve
                  </span>
                </div>
                <div
                  className={`grid gap-2.5 ${
                    weightOptions.length === 1
                      ? 'grid-cols-1'
                      : weightOptions.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-3'
                  }`}
                >
                  {weightOptions.map((w) => {
                    const variant = getVariantForWeight(w);
                    const wStock = variant?.stock ?? 0;
                    const wInCart = variant ? getVariantQtyInCart(variant.id) : 0;
                    const wRemaining = Math.max(0, wStock - wInCart);
                    const isOut = wRemaining <= 0;
                    const isSelected = effectiveWeight === w;
                    const price = getPriceForWeight(w);
                    const unitCost = price / weightToGrams(w);
                    const savingsPct =
                      w !== baseWeight && baseUnitPrice > 0
                        ? Math.round(
                            ((baseUnitPrice - unitCost) / baseUnitPrice) * 100,
                          )
                        : 0;

                    return (
                      <button
                        key={w}
                        type="button"
                        disabled={isOut}
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedWeight(w);
                          setQuantity(1);
                        }}
                        className={`min-h-[68px] flex flex-col items-center justify-center p-2.5 rounded-[12px] text-center tabular-nums border transition-colors ${
                          isOut
                            ? 'bg-[var(--color-bg-oat)]/60 border-[var(--color-border)] text-[var(--color-text-muted)] opacity-60'
                            : isSelected
                              ? 'bg-[var(--color-bg-anchor)] text-white border-[var(--color-bg-anchor)]'
                              : 'ptw-btn-surface text-[var(--color-text-primary)]'
                        }`}
                      >
                        <span className="text-sm font-bold">{w}</span>
                        <span
                          className={`text-xs mt-0.5 ${
                            isSelected && !isOut
                              ? 'text-[#EFE4DA]'
                              : 'text-[var(--color-text-secondary)]'
                          }`}
                        >
                          Rp {price.toLocaleString('id-ID')}
                        </span>
                        {isOut ? (
                          <span className="text-xs font-semibold text-[var(--color-danger)] mt-1">
                            Habis
                          </span>
                        ) : savingsPct > 0 ? (
                          <span className="mt-1 px-2 py-0.5 rounded-full bg-[var(--ptw-crema-300)] text-[var(--ptw-espresso-900)] text-xs font-bold">
                            Hemat {savingsPct}%
                          </span>
                        ) : (
                          <span
                            className={`text-xs mt-1 ${
                              isSelected
                                ? 'text-[var(--ptw-gold-200)]'
                                : 'text-[var(--color-text-muted)]'
                            }`}
                          >
                            Sisa {wRemaining}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {alreadyInCart > 0 && (
                  <p className="text-xs text-[var(--color-text-secondary)] bg-[var(--color-bg-oat)] rounded-[10px] px-3 py-2 tabular-nums">
                    Di keranjang sudah ada{' '}
                    <strong className="text-[var(--color-text-primary)]">
                      {alreadyInCart}x {effectiveWeight}
                    </strong>{' '}
                    (termasuk gilingan lain). Sisa stok yang dapat ditambahkan:{' '}
                    <strong className="text-[var(--color-text-primary)]">
                      {remainingStock}
                    </strong>
                    .
                  </p>
                )}
              </fieldset>

              {/* Grind Profile Selector + Contextual Help */}
              <fieldset className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <legend className="text-sm font-bold text-[var(--color-text-primary)]">
                    Pilih Profil Gilingan
                  </legend>
                  <button
                    type="button"
                    onClick={() => setShowGrindGuide(true)}
                    className="min-h-[36px] text-xs font-semibold text-[var(--color-text-accent)] hover:underline underline-offset-4 inline-flex items-center gap-1"
                  >
                    <BookOpen size={15} weight="duotone" aria-hidden="true" />
                    <span>Panduan Gilingan</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {grindOptions.map((g) => {
                    const isSelected = selectedGrind === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          grindTouchedRef.current = true;
                          setSelectedGrind(g.id);
                        }}
                        className={`w-full min-h-[56px] text-left flex items-start gap-3 p-3 rounded-[14px] border transition-colors ${
                          isSelected
                            ? 'bg-[#FDF6F0] border-2 border-[var(--color-accent)]'
                            : 'bg-white border-[var(--color-border)] hover:border-[#C7B7A6]'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-[8px] flex items-center justify-center shrink-0 mt-0.5 ${
                            isSelected
                              ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-crema-300)]'
                              : 'bg-[var(--color-bg-oat)] text-[var(--color-text-secondary)]'
                          }`}
                        >
                          <Coffee size={18} weight="duotone" aria-hidden="true" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                              {g.label}
                            </span>
                            {g.recommended && (
                              <span className="px-2 py-0.5 rounded-full bg-[var(--ptw-crema-300)] text-[var(--ptw-espresso-900)] text-xs font-semibold">
                                Rekomendasi
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                            {g.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* Custom Notes */}
              <div className="space-y-1.5">
                <label
                  htmlFor="product-custom-notes"
                  className="text-xs font-bold text-[var(--color-text-primary)] block"
                >
                  Catatan Pesanan (Opsional)
                </label>
                <input
                  id="product-custom-notes"
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Contoh: Packing double seal, giling untuk V60 18g..."
                  className="w-full min-h-[44px] bg-white border border-[var(--color-border)] rounded-[12px] px-3.5 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]"
                />
              </div>
            </div>

            {/* Sticky Solid Footer */}
            <div className="p-4 bg-white border-t border-[var(--color-border)] flex items-center gap-3 shrink-0">
              <div className="flex items-center rounded-full p-1 ptw-surface-recessed">
                <button
                  type="button"
                  aria-label="Kurangi jumlah"
                  disabled={remainingStock <= 0 || effectiveQty <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--color-text-primary)] hover:bg-white transition-colors"
                >
                  <Minus size={16} weight="bold" aria-hidden="true" />
                </button>
                <span
                  aria-live="polite"
                  className="min-w-[28px] text-center text-sm font-bold text-[var(--color-text-primary)] tabular-nums"
                >
                  {effectiveQty}
                </span>
                <button
                  type="button"
                  aria-label="Tambah jumlah"
                  disabled={remainingStock <= 0 || effectiveQty >= remainingStock}
                  onClick={() =>
                    setQuantity((q) => Math.min(remainingStock, q + 1))
                  }
                  className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--color-text-primary)] hover:bg-white transition-colors"
                >
                  <Plus size={16} weight="bold" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                disabled={isStoreClosed || remainingStock <= 0}
                onClick={handleAddToCart}
                className="flex-1 min-h-[48px] px-4 rounded-full ptw-btn-terracotta text-sm font-semibold inline-flex items-center justify-center gap-2 tabular-nums"
              >
                <ShoppingBag size={18} weight="bold" aria-hidden="true" />
                <span>
                  {isStoreClosed
                    ? 'Toko Tutup'
                    : remainingStock <= 0
                      ? 'Stok Habis'
                      : `Tambah · Rp ${subtotal.toLocaleString('id-ID')}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ProductDetailModal: React.FC = () => {
  const { selectedProductModal, setSelectedProductModal } = useBrewSpace();
  const handleClose = useCallback(() => {
    setSelectedProductModal(null);
  }, [setSelectedProductModal]);

  if (!selectedProductModal) return null;
  return (
    <ProductDetailModalContent
      key={selectedProductModal.id}
      product={selectedProductModal}
      onClose={handleClose}
    />
  );
};
