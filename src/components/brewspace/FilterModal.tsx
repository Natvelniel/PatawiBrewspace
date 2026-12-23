'use client';

import React, { useCallback, useRef, useState } from 'react';
import {
  X,
  ArrowCounterClockwise,
  Check,
  SlidersHorizontal,
  ArrowsDownUp,
} from '@phosphor-icons/react';
import {
  getNormalizedPricePerKg,
  matchesProductCategory,
  useBrewSpace,
  type BrewFilterCriteria,
  type BrewRoastFilter,
} from '@/context/BrewSpaceProvider';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';

const FilterModalContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const {
    filterCriteria,
    setFilterCriteria,
    setSelectedCategory,
    setSelectedRoast,
    showToast,
    products,
  } = useBrewSpace();

  const [draft, setDraft] = useState<BrewFilterCriteria>({ ...filterCriteria });
  const dialogRef = useRef<HTMLDivElement>(null);
  const captureOpener = useDialogFocusRestore(true);

  useDialogKeyTrap({
    dialogRef,
    onCaptureOpener: captureOpener,
    onClose,
  });

  const categories = [
    'Semua',
    'Premium Espresso Blend',
    'Komersial Espresso Blend',
    'Robusta',
  ];
  const roastLevels: BrewRoastFilter[] = ['Semua', 'Medium', 'Medium-Dark'];
  const processes = ['Semua', 'House Blend', 'Commercial Blend', 'Natural'];
  const priceRanges = [
    { label: 'Semua Harga', max: 0 },
    { label: '≤ Rp 250.000 / kg', max: 250000 },
    { label: 'Rp 250.000 – Rp 350.000 / kg', max: 350000 },
    { label: '> Rp 350.000 / kg', max: 999999 },
  ];
  const sortOptions = [
    { id: 'featured', label: 'Urutan Standar Katalog' },
    { id: 'price-asc', label: 'Harga Terendah (per kg)' },
    { id: 'price-desc', label: 'Harga Tertinggi (per kg)' },
  ] as const;

  const matchingCount = products.filter((p) => {
    if (draft.category !== 'Semua' && !matchesProductCategory(p, draft.category)) {
      return false;
    }
    if (draft.roast !== 'Semua') {
      if (draft.roast === 'Light' && !p.roastLevel.includes('Light')) return false;
      if (
        draft.roast === 'Medium' &&
        p.roastLevel !== 'Medium' &&
        p.roastLevel !== 'Light-Med'
      ) {
        return false;
      }
      if (draft.roast === 'Medium-Dark' && p.roastLevel !== 'Medium-Dark') {
        return false;
      }
    }
    if (draft.process !== 'Semua' && p.process !== draft.process) return false;
    if (draft.maxPrice > 0) {
      const perKg = getNormalizedPricePerKg(p);
      if (draft.maxPrice === 250000 && perKg > 250000) return false;
      if (draft.maxPrice === 350000 && (perKg <= 250000 || perKg > 350000)) {
        return false;
      }
      if (draft.maxPrice === 999999 && perKg <= 350000) return false;
    }
    return true;
  }).length;

  const handleApply = () => {
    setFilterCriteria(draft);
    setSelectedCategory(draft.category);
    setSelectedRoast(draft.roast);
    showToast(`Filter diterapkan (${matchingCount} produk).`);
    onClose();
  };

  const handleResetDraft = () => {
    setDraft({
      category: 'Semua',
      roast: 'Semua',
      process: 'Semua',
      maxPrice: 0,
      sortBy: 'featured',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#160C07]/65 overscroll-contain p-0 md:p-4 ptw-backdrop-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ptw-filter-modal-title"
        className="w-full max-w-[460px] rounded-t-[28px] md:rounded-[28px] max-h-[90dvh] flex flex-col overflow-hidden ptw-surface-modal font-sans touch-auto ptw-sheet-in md:ptw-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center md:hidden shrink-0 bg-white">
          <div className="w-12 h-1 bg-[var(--color-border-strong)] rounded-full" />
        </div>

        <div className="px-5 py-3.5 flex items-center justify-between border-b border-[var(--color-border)] bg-white shrink-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal
              className="w-4 h-4 text-[var(--color-text-accent)]"
              aria-hidden="true"
            />
            <h2
              id="ptw-filter-modal-title"
              className="font-serif text-lg font-bold text-[var(--color-text-primary)]"
            >
              Filter &amp; Urutkan
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleResetDraft}
              className="min-h-[44px] px-3 rounded-full text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-soft)] inline-flex items-center gap-1"
            >
              <ArrowCounterClockwise className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup filter tanpa menyimpan"
              className="min-w-[44px] min-h-[44px] rounded-full ptw-btn-surface flex items-center justify-center"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5 bg-[var(--color-bg-soft)]">
          <fieldset className="space-y-2.5">
            <legend className="text-xs font-bold text-[var(--color-text-primary)]">
              Kategori Produk
            </legend>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = draft.category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft((prev) => ({ ...prev, category: cat }))}
                    className={`min-h-[44px] px-4 rounded-full text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)]'
                        : 'ptw-btn-surface'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2.5">
            <legend className="text-xs font-bold text-[var(--color-text-primary)]">
              Profil Sangrai (Roast Level)
            </legend>
            <div className="flex flex-wrap gap-2">
              {roastLevels.map((roast) => {
                const active = draft.roast === roast;
                return (
                  <button
                    key={roast}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft((prev) => ({ ...prev, roast }))}
                    className={`min-h-[44px] px-4 rounded-full text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)]'
                        : 'ptw-btn-surface'
                    }`}
                  >
                    {roast}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2.5">
            <legend className="text-xs font-bold text-[var(--color-text-primary)]">
              Proses Kopi
            </legend>
            <div className="flex flex-wrap gap-2">
              {processes.map((proc) => {
                const active = draft.process === proc;
                return (
                  <button
                    key={proc}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft((prev) => ({ ...prev, process: proc }))}
                    className={`min-h-[44px] px-4 rounded-full text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)]'
                        : 'ptw-btn-surface'
                    }`}
                  >
                    {proc}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-xs font-bold text-[var(--color-text-primary)]">
              Rentang Harga (Setara per kg)
            </legend>
            <div className="space-y-2">
              {priceRanges.map((range) => {
                const active = draft.maxPrice === range.max;
                return (
                  <button
                    key={range.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, maxPrice: range.max }))
                    }
                    className={`w-full min-h-[44px] px-4 rounded-[12px] text-xs font-semibold flex items-center justify-between transition-colors ${
                      active
                        ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)]'
                        : 'ptw-btn-surface'
                    }`}
                  >
                    <span className="tabular-nums">{range.label}</span>
                    {active && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-xs font-bold text-[var(--color-text-primary)] flex items-center gap-1.5">
              <ArrowsDownUp className="w-3.5 h-3.5 text-[var(--color-text-accent)]" aria-hidden="true" />
              <span>Urutkan Berdasarkan</span>
            </legend>
            <div className="space-y-2">
              {sortOptions.map((opt) => {
                const active = draft.sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, sortBy: opt.id }))
                    }
                    className={`w-full min-h-[44px] px-4 rounded-[12px] text-xs font-semibold flex items-center justify-between transition-colors ${
                      active
                        ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)]'
                        : 'ptw-btn-surface'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>

        <div className="p-4 bg-white border-t border-[var(--color-border)] flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-5 rounded-full ptw-btn-surface text-xs font-semibold"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="flex-1 min-h-[46px] px-5 rounded-full ptw-btn-espresso text-sm font-semibold tabular-nums"
          >
            Tampilkan {matchingCount} Produk
          </button>
        </div>
      </div>
    </div>
  );
};

export const FilterModal: React.FC = () => {
  const { showFilterModal, setShowFilterModal } = useBrewSpace();
  const handleClose = useCallback(() => {
    setShowFilterModal(false);
  }, [setShowFilterModal]);

  if (!showFilterModal) return null;
  return <FilterModalContent onClose={handleClose} />;
};
