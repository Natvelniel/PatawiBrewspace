'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  Coffee,
  MagnifyingGlass,
  SlidersHorizontal,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  getNormalizedPricePerKg,
  matchesProductCategory,
  useBrewSpace,
} from '@/context/BrewSpaceProvider';
import { ProductGridCard } from './ProductGridCard';

export const CatalogView: React.FC = () => {
  const {
    searchQuery,
    setSearchQuery,
    setSelectedProductModal,
    favorites,
    toggleFavorite,
    setShowFilterModal,
    filterCriteria,
    setFilterCriteria,
    setSelectedCategory,
    setSelectedRoast,
    resetFilter,
    products,
    catalogLoading,
    catalogError,
    refreshCatalog,
    isMemberActive,
  } = useBrewSpace();

  const [poppedFavId, setPoppedFavId] = useState<string | null>(null);
  const popTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleToggleFavorite = (productId: string) => {
    setPoppedFavId(productId);
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    popTimerRef.current = setTimeout(() => setPoppedFavId(null), 360);
    void toggleFavorite(productId);
  };

  const categories = [
    'Semua',
    'Premium Espresso Blend',
    'Komersial Espresso Blend',
    'Robusta',
  ];

  const catTrayRef = useRef<HTMLDivElement>(null);
  const catBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [catPill, setCatPill] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const measureCatPill = useCallback(() => {
    const el = catBtnRefs.current[filterCriteria.category];
    if (!el) return;
    setCatPill({ left: el.offsetLeft, width: el.offsetWidth });
  }, [filterCriteria.category]);

  useEffect(() => {
    measureCatPill();
    const trayEl = catTrayRef.current;
    if (!trayEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureCatPill());
    ro.observe(trayEl);
    return () => ro.disconnect();
  }, [measureCatPill]);

  const filtered = useMemo(() => {
    const list = products.filter((p) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          p.name.toLowerCase().includes(q) ||
          p.region.toLowerCase().includes(q) ||
          p.flavorNotes.some((n) => n.toLowerCase().includes(q));
        if (!match) return false;
      }
      if (
        filterCriteria.category !== 'Semua' &&
        !matchesProductCategory(p, filterCriteria.category)
      ) {
        return false;
      }
      if (filterCriteria.roast !== 'Semua') {
        if (filterCriteria.roast === 'Light' && !p.roastLevel.includes('Light')) {
          return false;
        }
        if (
          filterCriteria.roast === 'Medium' &&
          p.roastLevel !== 'Medium' &&
          p.roastLevel !== 'Light-Med'
        ) {
          return false;
        }
        if (
          filterCriteria.roast === 'Medium-Dark' &&
          p.roastLevel !== 'Medium-Dark'
        ) {
          return false;
        }
      }
      if (
        filterCriteria.process !== 'Semua' &&
        p.process !== filterCriteria.process
      ) {
        return false;
      }
      if (filterCriteria.maxPrice > 0) {
        const perKg = getNormalizedPricePerKg(p);
        if (filterCriteria.maxPrice === 250000 && perKg > 250000) return false;
        if (
          filterCriteria.maxPrice === 350000 &&
          (perKg <= 250000 || perKg > 350000)
        ) {
          return false;
        }
        if (filterCriteria.maxPrice === 999999 && perKg <= 350000) return false;
      }
      return true;
    });

    if (filterCriteria.sortBy === 'price-asc') {
      list.sort((a, b) => getNormalizedPricePerKg(a) - getNormalizedPricePerKg(b));
    } else if (filterCriteria.sortBy === 'price-desc') {
      list.sort((a, b) => getNormalizedPricePerKg(b) - getNormalizedPricePerKg(a));
    } else if (filterCriteria.sortBy === 'cupping') {
      list.sort((a, b) => b.scores.cuppingScore - a.scores.cuppingScore);
    }

    return list;
  }, [products, searchQuery, filterCriteria]);

  const hasActiveFilters =
    filterCriteria.category !== 'Semua' ||
    filterCriteria.roast !== 'Semua' ||
    filterCriteria.process !== 'Semua' ||
    filterCriteria.maxPrice > 0 ||
    searchQuery.trim().length > 0;

  return (
    <div className="px-4 sm:px-6 pt-5 pb-8 space-y-5 font-sans">
      <div className="space-y-1">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)]">
            Katalog Biji Kopi
          </h1>
          <span className="text-xs font-semibold text-[var(--color-text-muted)] tabular-nums whitespace-nowrap shrink-0">
            {filtered.length} produk
          </span>
        </div>
        <p className="text-sm text-[var(--color-text-secondary)] text-pretty">
          Harga per kemasan. Perbandingan filter dihitung setara per{'\u00A0'}kg.
        </p>
      </div>

      {/* Full-width Search & Filter Rail */}
      <div className="flex items-center gap-2.5 w-full">
        <div className="flex-1 min-h-[46px] flex items-center ptw-surface-card rounded-full px-4 focus-within:ring-2 focus-within:ring-[var(--color-accent)] transition-shadow">
          <label htmlFor="catalog-search-input" className="sr-only">
            Cari varietas, daerah asal, atau catatan rasa
          </label>
          <MagnifyingGlass
            size={18}
            className="text-[var(--color-text-muted)] mr-2.5 shrink-0"
            aria-hidden="true"
          />
          <input
            id="catalog-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari biji kopi atau rasa..."
            className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] rounded-full hover:bg-[var(--color-bg-soft)]"
            >
              <X size={16} weight="bold" aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowFilterModal(true)}
          aria-label="Buka filter dan urutan katalog"
          className="min-h-[46px] min-w-[46px] px-4 rounded-full ptw-btn-surface inline-flex items-center justify-center gap-2 text-xs font-semibold shrink-0"
        >
          <SlidersHorizontal size={17} weight="bold" aria-hidden="true" />
          <span className="hidden sm:inline">Filter</span>
        </button>
      </div>

      {/* Category Pills inside Recessed Tray with Gliding Active Pill */}
      <div
        ref={catTrayRef}
        className="relative inline-flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar p-1.5 rounded-full ptw-surface-recessed"
      >
        {catPill.width > 0 && (
          <span
            aria-hidden="true"
            className="ptw-sliding-pill bg-[var(--ptw-espresso-900)] rounded-full absolute top-1.5 bottom-1.5 left-0 pointer-events-none"
            style={{
              width: catPill.width,
              transform: `translateX(${catPill.left}px)`,
            }}
          />
        )}
        {categories.map((cat) => {
          const isActive = filterCriteria.category === cat;
          const useStaticBg = isActive && catPill.width === 0;
          return (
            <button
              key={cat}
              ref={(el) => {
                catBtnRefs.current[cat] = el;
              }}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                setSelectedCategory(cat);
                setFilterCriteria((prev) => ({ ...prev, category: cat }));
              }}
              className={`relative z-10 min-h-[40px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-500 ${
                isActive
                  ? `text-[var(--ptw-gold-200)] ${useStaticBg ? 'bg-[var(--ptw-espresso-900)]' : ''}`
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* All Active Filter Chips */}
      {hasActiveFilters && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-[var(--color-text-muted)]">
            Filter:
          </span>
          {searchQuery.trim() && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-[var(--color-bg-surface)] border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)]"
            >
              <span>“{searchQuery.trim()}”</span>
              <X size={13} weight="bold" className="text-[var(--color-text-muted)]" aria-hidden="true" />
            </button>
          )}
          {filterCriteria.category !== 'Semua' && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('Semua');
                setFilterCriteria((prev) => ({ ...prev, category: 'Semua' }));
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-[var(--color-bg-surface)] border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)]"
            >
              <span>{filterCriteria.category}</span>
              <X size={13} weight="bold" className="text-[var(--color-text-muted)]" aria-hidden="true" />
            </button>
          )}
          {filterCriteria.roast !== 'Semua' && (
            <button
              type="button"
              onClick={() => {
                setSelectedRoast('Semua');
                setFilterCriteria((prev) => ({ ...prev, roast: 'Semua' }));
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-[var(--color-bg-surface)] border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)]"
            >
              <span>Sangrai: {filterCriteria.roast}</span>
              <X size={13} weight="bold" className="text-[var(--color-text-muted)]" aria-hidden="true" />
            </button>
          )}
          {filterCriteria.process !== 'Semua' && (
            <button
              type="button"
              onClick={() =>
                setFilterCriteria((prev) => ({ ...prev, process: 'Semua' }))
              }
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-[var(--color-bg-surface)] border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)]"
            >
              <span>Proses: {filterCriteria.process}</span>
              <X size={13} weight="bold" className="text-[var(--color-text-muted)]" aria-hidden="true" />
            </button>
          )}
          {filterCriteria.maxPrice > 0 && (
            <button
              type="button"
              onClick={() =>
                setFilterCriteria((prev) => ({ ...prev, maxPrice: 0 }))
              }
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-[var(--color-bg-surface)] border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)]"
            >
              <span>
                {filterCriteria.maxPrice === 250000
                  ? '≤ Rp 250rb/kg'
                  : filterCriteria.maxPrice === 350000
                    ? 'Rp 250rb–350rb/kg'
                    : '> Rp 350rb/kg'}
              </span>
              <X size={13} weight="bold" className="text-[var(--color-text-muted)]" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={resetFilter}
            className="min-h-[36px] px-3 text-xs font-semibold text-[var(--color-text-accent)] hover:underline underline-offset-4"
          >
            Reset Semua
          </button>
        </div>
      )}

      {catalogError && (
        <div
          role="alert"
          className="rounded-[16px] bg-[var(--color-danger-bg)] border border-[var(--color-danger)]/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-[var(--color-danger)]">
            <WarningCircle size={20} weight="fill" className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>{catalogError}</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshCatalog()}
            className="min-h-[44px] px-4 rounded-full bg-[var(--color-danger)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <ArrowCounterClockwise size={15} weight="bold" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {catalogLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {[0, 1, 2, 3, 4, 5].map((slot) => (
            <div
              key={slot}
              className="ptw-surface-card rounded-[18px] sm:rounded-[24px] p-2.5 sm:p-3.5 space-y-2.5 sm:space-y-3"
            >
              <div className="aspect-square w-full rounded-[10px] sm:rounded-[14px] ptw-shimmer" />
              <div className="h-4 w-1/2 rounded-full ptw-shimmer" />
              <div className="h-5 w-3/4 rounded-full ptw-shimmer" />
              <div className="h-11 w-full rounded-full ptw-shimmer" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="ptw-surface-card rounded-[24px] p-10 text-center space-y-3">
          <Coffee
            size={36}
            weight="duotone"
            className="text-[var(--color-text-accent)] mx-auto"
            aria-hidden="true"
          />
          <h2 className="font-serif text-lg font-bold text-[var(--color-text-primary)]">
            Tidak Ada Produk yang Cocok
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Ubah kata kunci pencarian atau reset filter untuk melihat semua biji
            kopi Patawi.
          </p>
          <button
            type="button"
            onClick={resetFilter}
            className="min-h-[44px] px-5 rounded-full ptw-btn-terracotta text-xs font-semibold"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {filtered.map((p, idx) => (
            <ProductGridCard
              key={p.id}
              product={p}
              isFavorite={favorites.includes(p.id)}
              isPopped={poppedFavId === p.id}
              isMemberActive={isMemberActive}
              staggerIndex={idx}
              onSelect={setSelectedProductModal}
              onToggleFavorite={handleToggleFavorite}
            />
          ))}
        </div>
      )}
    </div>
  );
};
