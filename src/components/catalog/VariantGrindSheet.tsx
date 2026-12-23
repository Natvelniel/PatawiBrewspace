'use client';

import { Minus, Plus, X } from '@phosphor-icons/react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { formatGrams, formatRupiah } from '@/lib/format';
import {
  GRIND_PROFILES,
  type GrindProfile,
  type ProductDto,
  type ProductVariantDto,
} from '@/lib/types/domain';

export interface VariantGrindSheetProps {
  product: ProductDto | null;
  isMemberActive?: boolean;
  triggerElement?: HTMLElement | null;
  onClose: () => void;
}

function getDefaultVariant(product: ProductDto): ProductVariantDto | null {
  if (product.variants.length === 0) return null;
  return (
    product.variants.find((v) => v.isActive && v.stock > 0) ??
    product.variants.find((v) => v.isActive) ??
    product.variants[0] ??
    null
  );
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(', ');
  return Array.from(container.querySelectorAll<HTMLElement>(selector));
}

function VariantGrindSheetDialog({
  product,
  isMemberActive = false,
  triggerElement,
  onCaptureOpener,
  onClose,
}: {
  product: ProductDto;
  isMemberActive?: boolean;
  triggerElement?: HTMLElement | null;
  onCaptureOpener: (opener: HTMLElement | null) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const { items, isMemberActive: cartMemberActive, addItem } = useCart();
  const effectiveMember = isMemberActive || cartMemberActive;

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const hasFocusedOnMountRef = useRef(false);

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    () => getDefaultVariant(product)?.id ?? '',
  );
  const [selectedGrind, setSelectedGrind] = useState<GrindProfile>('Biji Utuh');
  const [qty, setQty] = useState<number>(1);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (hasFocusedOnMountRef.current) return;
    hasFocusedOnMountRef.current = true;
    // Capture opener before moving focus into the dialog so omitted triggerElement resolves accurately.
    const opener =
      triggerElement ??
      (typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
    onCaptureOpener(opener);
    closeButtonRef.current?.focus();
  }, [triggerElement, onCaptureOpener]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = getFocusableElements(dialogRef.current);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const activeVariants = product.variants.filter((v) => v.isActive);
  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) ??
    getDefaultVariant(product);

  const variantCartLines = selectedVariant
    ? items.filter((item) => item.variantId === selectedVariant.id)
    : [];
  const totalVariantInCart = variantCartLines.reduce(
    (sum, item) => sum + item.qty,
    0,
  );
  const remainingAvailable = selectedVariant
    ? Math.max(0, selectedVariant.stock - totalVariantInCart)
    : 0;
  const effectiveQty =
    remainingAvailable === 0 ? 0 : Math.min(Math.max(1, qty), remainingAvailable);

  const unitPrice = selectedVariant
    ? effectiveMember
      ? selectedVariant.priceMember
      : selectedVariant.priceRegular
    : 0;

  const cartLinesSummary = variantCartLines
    .map((line) => `${line.qty}x ${line.grindProfile}`)
    .join(', ');

  const handleSelectVariant = (variant: ProductVariantDto) => {
    setSelectedVariantId(variant.id);
    setQty(1);
    setSubmitError(null);
  };

  const handleSelectGrind = (profile: GrindProfile) => {
    setSelectedGrind(profile);
    setSubmitError(null);
  };

  const handleAdd = () => {
    if (!selectedVariant || effectiveQty <= 0) return;
    const result = addItem({
      product,
      variant: selectedVariant,
      grindProfile: selectedGrind,
      qty: effectiveQty,
    });
    if (!result.ok) {
      setSubmitError(
        result.error ?? 'Gagal menambahkan item ke keranjang.',
      );
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overscroll-contain p-0 md:items-center md:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Tutup pilihan varian"
        data-testid="variant-sheet-backdrop"
        onClick={onClose}
        className="fixed inset-0 bg-[var(--color-bg-anchor-deep)]/60"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-[var(--ptw-radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[var(--ptw-shadow-float)] md:max-w-lg md:rounded-[var(--ptw-radius-lg)] md:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] pb-4">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-xl font-bold text-[var(--color-text-primary)]"
            >
              {product.name}
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              {product.tastingNotes || product.description}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Tutup pilihan varian"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/40 bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-border)]"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <p className="mb-2.5 text-sm font-semibold text-[var(--color-text-primary)]">
              1. Pilih Ukuran Kemasan
            </p>
            <div
              role="radiogroup"
              aria-label="Ukuran Kemasan"
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
            >
              {activeVariants.map((variant) => {
                const isSelected = selectedVariant?.id === variant.id;
                const price = effectiveMember
                  ? variant.priceMember
                  : variant.priceRegular;
                const isOut = variant.stock <= 0;

                return (
                  <button
                    key={variant.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isOut}
                    onClick={() => handleSelectVariant(variant)}
                    className={`flex min-h-[44px] flex-col items-start justify-between rounded-[var(--ptw-radius-md)] border p-3 text-left transition-colors duration-150 ${
                      isSelected
                        ? 'border-[var(--color-text-accent)] bg-[var(--color-bg-canvas)] ring-1 ring-[var(--color-text-accent)]'
                        : 'border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-canvas)]'
                    }`}
                  >
                    <span className="text-sm font-bold tabular-nums text-[var(--color-text-primary)]">
                      {formatGrams(variant.sizeGrams)}
                    </span>
                    <span className="mt-1 text-sm font-semibold tabular-nums text-[var(--color-text-accent)]">
                      {formatRupiah(price)}
                    </span>
                    <span
                      className={`mt-1 text-xs font-medium tabular-nums ${
                        isOut
                          ? 'text-[var(--color-danger)]'
                          : variant.stock <= 5
                            ? 'text-[var(--color-warning)]'
                            : 'text-[var(--color-text-secondary)]'
                      }`}
                    >
                      {isOut
                        ? 'Habis'
                        : variant.stock <= 5
                          ? `Sisa ${variant.stock}`
                          : `Stok ${variant.stock}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2.5 text-sm font-semibold text-[var(--color-text-primary)]">
              2. Pilih Profil Gilingan
            </p>
            <div
              role="radiogroup"
              aria-label="Profil Gilingan"
              className="grid grid-cols-2 gap-2.5"
            >
              {GRIND_PROFILES.map((profile) => {
                const isSelected = selectedGrind === profile;
                const qtyInCart =
                  variantCartLines.find((l) => l.grindProfile === profile)
                    ?.qty ?? 0;

                return (
                  <button
                    key={profile}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => handleSelectGrind(profile)}
                    className={`flex min-h-[44px] flex-col items-start justify-center rounded-[var(--ptw-radius-md)] border px-3 py-2.5 text-left transition-colors duration-150 ${
                      isSelected
                        ? 'border-[var(--color-text-accent)] bg-[var(--color-bg-canvas)] ring-1 ring-[var(--color-text-accent)]'
                        : 'border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-canvas)]'
                    }`}
                  >
                    <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {profile}
                    </span>
                    {qtyInCart > 0 && (
                      <span className="mt-0.5 text-xs font-medium tabular-nums text-[var(--color-success)]">
                        {qtyInCart} di keranjang
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {selectedVariant && variantCartLines.length > 0 && (
              <p
                role="status"
                className="mt-3 rounded-[var(--ptw-radius-sm)] border border-[var(--color-text-accent)]/30 bg-[var(--color-bg-canvas)] px-3 py-2 text-xs leading-relaxed tabular-nums text-[var(--color-text-primary)]"
              >
                {`Di keranjang: ${cartLinesSummary} (sisa stok tersedia: ${remainingAvailable})`}
              </p>
            )}
          </div>

          <div className="border-t border-[var(--color-border)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Jumlah
                </p>
                <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                  Maksimal dapat ditambah: {remainingAvailable}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Kurangi jumlah"
                  disabled={effectiveQty <= 1}
                  onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/50 bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
                >
                  <Minus size={18} weight="bold" aria-hidden="true" />
                </button>
                <span
                  aria-live="polite"
                  className="min-w-[2.5rem] text-center text-base font-bold tabular-nums text-[var(--color-text-primary)]"
                >
                  {effectiveQty}
                </span>
                <button
                  type="button"
                  aria-label="Tambah jumlah"
                  disabled={
                    remainingAvailable === 0 || effectiveQty >= remainingAvailable
                  }
                  onClick={() =>
                    setQty((prev) => Math.min(remainingAvailable, prev + 1))
                  }
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/50 bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
                >
                  <Plus size={18} weight="bold" aria-hidden="true" />
                </button>
              </div>
            </div>

            {selectedVariant && remainingAvailable === 0 && (
              <p
                role="status"
                className="mt-3 rounded-[var(--ptw-radius-sm)] bg-[var(--color-warning-bg)] px-3 py-2 text-xs font-medium text-[var(--color-warning)]"
              >
                {selectedVariant.stock === 0
                  ? 'Stok varian ini sedang habis.'
                  : 'Seluruh stok tersedia untuk varian ini sudah ada di keranjang Anda.'}
              </p>
            )}

            {submitError && (
              <p
                role="alert"
                className="mt-3 rounded-[var(--ptw-radius-sm)] bg-[var(--color-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--color-danger)]"
              >
                {submitError}
              </p>
            )}

            <button
              type="button"
              disabled={!selectedVariant || remainingAvailable === 0 || effectiveQty <= 0}
              onClick={handleAdd}
              className="mt-4 inline-flex min-h-[48px] w-full items-center justify-between rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-3 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
            >
              <span>Tambah ke Keranjang</span>
              <span className="tabular-nums font-bold">
                {formatRupiah(unitPrice * effectiveQty)}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function VariantGrindSheet({
  product,
  isMemberActive = false,
  triggerElement,
  onClose,
}: VariantGrindSheetProps) {
  const wasOpenRef = useRef(false);
  const restoreFocusTargetRef = useRef<HTMLElement | null>(null);

  const handleCaptureOpener = useCallback((opener: HTMLElement | null) => {
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      restoreFocusTargetRef.current = opener;
    }
  }, []);

  useEffect(() => {
    if (!product && wasOpenRef.current) {
      wasOpenRef.current = false;
      const target = restoreFocusTargetRef.current;
      restoreFocusTargetRef.current = null;
      if (target && typeof target.focus === 'function') {
        target.focus();
      }
    }
  }, [product]);

  if (!product) {
    return null;
  }

  return (
    <VariantGrindSheetDialog
      key={product.id}
      product={product}
      isMemberActive={isMemberActive}
      triggerElement={triggerElement}
      onCaptureOpener={handleCaptureOpener}
      onClose={onClose}
    />
  );
}
