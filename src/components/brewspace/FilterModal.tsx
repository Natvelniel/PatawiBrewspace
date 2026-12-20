'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  RotateCcw,
  Check,
  SlidersHorizontal,
  ArrowUpDown,
} from 'lucide-react';
import {
  getNormalizedPricePerKg,
  matchesProductCategory,
  useBrewSpace,
  type BrewRoastFilter,
} from '@/context/BrewSpaceProvider';

export const FilterModal: React.FC = () => {
  const {
    showFilterModal,
    setShowFilterModal,
    filterCriteria,
    setFilterCriteria,
    resetFilter,
    showToast,
    products,
  } = useBrewSpace();

  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleClose = useCallback(() => {
    if (isClosing || !showFilterModal) return;
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setShowFilterModal(false);
      setIsClosing(false);
      closeTimerRef.current = null;
    }, 180);
  }, [isClosing, showFilterModal, setShowFilterModal]);

  useEffect(() => {
    if (!showFilterModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showFilterModal, handleClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (!showFilterModal) return null;

  const categories = [
    'Semua',
    'Premium Espresso Blend',
    'Komersial Espresso Blend',
    'Robusta',
  ];
  const roastLevels: BrewRoastFilter[] = [
    'Semua',
    'Medium',
    'Medium-Dark',
  ];
  const processes = [
    'Semua',
    'House Blend',
    'Commercial Blend',
    'Natural',
  ];
  const priceRanges = [
    { label: 'Semua Harga', max: 0 },
    { label: '≤ Rp 250.000 / kg', max: 250000 },
    { label: 'Rp 250.000 - Rp 350.000 / kg', max: 350000 },
    { label: '> Rp 350.000 / kg', max: 999999 },
  ];
  const sortOptions = [
    { id: 'featured', label: 'Paling Sesuai / Rekomendasi' },
    { id: 'rating', label: 'Rating Tertinggi (★ 5.0 → 4.0)' },
    { id: 'cupping', label: 'Cupping Score Tertinggi' },
    { id: 'price-asc', label: 'Harga Terendah (Termurah)' },
    { id: 'price-desc', label: 'Harga Tertinggi' },
  ] as const;

  const matchingCount = products.filter((p) => {
    if (
      filterCriteria.category !== 'Semua' &&
      !matchesProductCategory(p, filterCriteria.category)
    ) {
      return false;
    }
    if (filterCriteria.roast !== 'Semua') {
      if (filterCriteria.roast === 'Light' && !p.roastLevel.includes('Light'))
        return false;
      if (
        filterCriteria.roast === 'Medium' &&
        p.roastLevel !== 'Medium' &&
        p.roastLevel !== 'Light-Med'
      )
        return false;
      if (
        filterCriteria.roast === 'Medium-Dark' &&
        p.roastLevel !== 'Medium-Dark'
      )
        return false;
    }
    if (
      filterCriteria.process !== 'Semua' &&
      p.process !== filterCriteria.process
    ) {
      return false;
    }
    if (filterCriteria.maxPrice > 0) {
      const perKg = getNormalizedPricePerKg(p);
      if (filterCriteria.maxPrice === 250000 && perKg > 250000)
        return false;
      if (
        filterCriteria.maxPrice === 350000 &&
        (perKg <= 250000 || perKg > 350000)
      )
        return false;
      if (filterCriteria.maxPrice === 999999 && perKg <= 350000)
        return false;
    }
    return true;
  }).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ptw-filter-modal-title"
      className={`fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#160C07]/55 backdrop-blur-md select-none p-0 md:p-4 ${
        isClosing ? 'ptw-backdrop-out' : 'ptw-backdrop-in'
      }`}
      onClick={handleClose}
    >
      <div
        className={`w-full max-w-[440px] bg-[#FAF7F2] rounded-t-[28px] md:rounded-[28px] max-h-[92vh] flex flex-col overflow-hidden ptw-surface-modal font-sans ${
          isClosing
            ? 'ptw-sheet-out md:ptw-modal-out'
            : 'ptw-sheet-in md:ptw-modal-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center md:hidden">
          <div className="w-12 h-1 bg-[#D9CEC5] rounded-full" />
        </div>

        <div className="px-6 py-4 flex items-center justify-between border-b border-[#ECE4DA] bg-white/85 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#C86826]" />
            <h3
              id="ptw-filter-modal-title"
              className="font-serif text-[18px] font-bold text-[#26160F]"
            >
              Filter &amp; Urutkan
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetFilter}
              className="min-h-[36px] text-xs text-[#75645C] hover:text-[#26160F] flex items-center gap-1 font-semibold cursor-pointer px-3 py-1.5 rounded-full hover:bg-[#EFE8E0] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full ptw-btn-orb text-[#5C4D46] hover:text-[#26160F] flex items-center justify-center cursor-pointer"
              aria-label="Tutup Filter"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto overscroll-contain space-y-5 no-scrollbar text-xs">
          <div>
            <label className="font-bold text-[#26160F] block mb-2 text-xs">
              Kategori Produk
            </label>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => {
                const isSelected = filterCriteria.category === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      setFilterCriteria((prev) => ({ ...prev, category: c }))
                    }
                    className={`px-3.5 py-1.5 rounded-full font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#26160F] text-[#FDB882] shadow-xs'
                        : 'bg-white text-[#5C4D46] border border-[#ECE4DA] hover:bg-[#FAF7F2]'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="font-bold text-[#26160F] block mb-2 text-xs">
              Profil Sangrai (Roast Level)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {roastLevels.map((r) => {
                const isSelected = filterCriteria.roast === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() =>
                      setFilterCriteria((prev) => ({ ...prev, roast: r }))
                    }
                    className={`px-3.5 py-1.5 rounded-full font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#26160F] text-[#FDB882] shadow-xs'
                        : 'bg-white text-[#5C4D46] border border-[#ECE4DA] hover:bg-[#FAF7F2]'
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="font-bold text-[#26160F] block mb-2 text-xs">
              Proses Kopi (Processing Method)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {processes.map((p) => {
                const isSelected = filterCriteria.process === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() =>
                      setFilterCriteria((prev) => ({ ...prev, process: p }))
                    }
                    className={`px-3.5 py-1.5 rounded-full font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#26160F] text-[#FDB882] shadow-xs'
                        : 'bg-white text-[#5C4D46] border border-[#ECE4DA] hover:bg-[#FAF7F2]'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="font-bold text-[#26160F] block mb-2 text-xs">
              Rentang Harga (Setara per kg)
            </label>
            <div className="grid grid-cols-1 gap-1.5">
              {priceRanges.map((pr) => {
                const isSelected = filterCriteria.maxPrice === pr.max;
                return (
                  <button
                    key={pr.label}
                    type="button"
                    onClick={() =>
                      setFilterCriteria((prev) => ({ ...prev, maxPrice: pr.max }))
                    }
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-[12px] border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#26160F] text-white border-[#26160F]'
                        : 'bg-white text-[#5C4D46] border-[#ECE4DA] hover:bg-[#FAF7F2]'
                    }`}
                  >
                    <span>{pr.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#FDB882]" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="font-bold text-[#26160F] flex items-center gap-1.5 mb-2 text-xs">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#C86826]" /> Urutkan
              Berdasarkan
            </label>
            <div className="grid grid-cols-1 gap-1.5">
              {sortOptions.map((s) => {
                const isSelected = filterCriteria.sortBy === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      setFilterCriteria((prev) => ({ ...prev, sortBy: s.id }))
                    }
                    className={`flex items-center justify-between px-3.5 py-2 rounded-[12px] border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#26160F] text-white border-[#26160F]'
                        : 'bg-white text-[#5C4D46] border-[#ECE4DA] hover:bg-[#FAF7F2]'
                    }`}
                  >
                    <span>{s.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#FDB882]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-4 bg-white border-t border-[#ECE4DA] flex items-center gap-3 rim-light">
          <button
            type="button"
            onClick={() => {
              handleClose();
              showToast(`Filter diterapkan: ${matchingCount} biji kopi ditemukan`);
            }}
            className="w-full min-h-[46px] ptw-btn-espresso py-3.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            Tampilkan {matchingCount} Biji Kopi
          </button>
        </div>
      </div>
    </div>
  );
};
