'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Star,
  SlidersHorizontal,
  Heart,
  Coffee,
} from 'lucide-react';
import { useBrewSpace } from '@/context/BrewSpaceProvider';

export const CatalogView: React.FC = () => {
  const {
    searchQuery,
    setSearchQuery,
    selectedOrigin,
    setSelectedOrigin,
    setSelectedProductModal,
    favorites,
    toggleFavorite,
    setShowFilterModal,
    filterCriteria,
    setFilterCriteria,
    resetFilter,
    products,
  } = useBrewSpace();

  const [poppedFavId, setPoppedFavId] = useState<string | null>(null);
  const popTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleToggleFavorite = (productId: string) => {
    setPoppedFavId(productId);
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    popTimerRef.current = setTimeout(() => setPoppedFavId(null), 260);
    void toggleFavorite(productId);
  };

  const origins = [
    'Semua Asal',
    'Aceh Gayo',
    'Toraja Sapan',
    'Bali Kintamani',
    'Flores Bajawa',
  ];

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

      if (selectedOrigin !== 'Semua Asal') {
        if (selectedOrigin === 'Aceh Gayo' && !p.name.includes('Aceh'))
          return false;
        if (selectedOrigin === 'Toraja Sapan' && !p.name.includes('Toraja'))
          return false;
        if (selectedOrigin === 'Bali Kintamani' && !p.name.includes('Bali'))
          return false;
        if (selectedOrigin === 'Flores Bajawa' && !p.name.includes('Flores'))
          return false;
      }

      if (filterCriteria.category !== 'Semua') {
        if (p.brewMethods && !p.brewMethods.includes(filterCriteria.category))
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

      if (filterCriteria.process !== 'Semua' && p.process !== filterCriteria.process) {
        return false;
      }

      if (filterCriteria.maxPrice > 0) {
        if (filterCriteria.maxPrice === 85000 && p.basePrice > 85000)
          return false;
        if (
          filterCriteria.maxPrice === 100000 &&
          (p.basePrice < 85000 || p.basePrice > 100000)
        )
          return false;
        if (filterCriteria.maxPrice === 999999 && p.basePrice <= 100000)
          return false;
      }

      return true;
    });

    if (filterCriteria.sortBy === 'rating') {
      list.sort((a, b) => b.rating - a.rating);
    } else if (filterCriteria.sortBy === 'price-asc') {
      list.sort((a, b) => a.basePrice - b.basePrice);
    } else if (filterCriteria.sortBy === 'price-desc') {
      list.sort((a, b) => b.basePrice - a.basePrice);
    } else if (filterCriteria.sortBy === 'cupping') {
      list.sort((a, b) => b.scores.cuppingScore - a.scores.cuppingScore);
    }

    return list;
  }, [products, searchQuery, selectedOrigin, filterCriteria]);

  const hasActiveFilters =
    selectedOrigin !== 'Semua Asal' ||
    filterCriteria.category !== 'Semua' ||
    filterCriteria.roast !== 'Semua' ||
    filterCriteria.process !== 'Semua' ||
    filterCriteria.maxPrice > 0 ||
    searchQuery.trim().length > 0;

  return (
    <div className="pb-28 md:pb-16 pt-4 space-y-5 px-4 sm:px-6 bg-transparent min-h-full font-sans">
      <div className="flex items-center gap-2.5 max-w-2xl">
        <div className="flex-1 min-h-[44px] flex items-center ptw-surface-card rounded-full px-4 py-2 focus-within:border-[#26160F] transition-colors">
          <Search className="w-4 h-4 text-[#75645C] mr-2.5 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari varietas, daerah asal, atau rasa..."
            className="w-full bg-transparent text-xs text-[#26160F] placeholder-[#75645C] focus:outline-hidden font-sans"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-7 h-7 flex items-center justify-center text-[#75645C] hover:text-[#26160F] text-sm font-bold cursor-pointer rounded-full hover:bg-[#F4EFE9]"
              aria-label="Hapus Pencarian"
            >
              ×
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowFilterModal(true)}
          className={`w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full shrink-0 cursor-pointer ${
            hasActiveFilters ? 'ptw-btn-espresso' : 'ptw-btn-surface'
          }`}
          title="Filter & Urutkan Katalog"
          aria-label="Buka Filter dan Pengurutan Katalog"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>

      {/* Origin Filter Pills */}
      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar -mx-2 px-2 py-3 -my-2">
        {origins.map((org) => {
          const isSelected = selectedOrigin === org;
          return (
            <button
              key={org}
              type="button"
              onClick={() => setSelectedOrigin(org)}
              className={`shrink-0 min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold cursor-pointer ${
                isSelected ? 'ptw-btn-espresso' : 'ptw-btn-surface'
              }`}
            >
              {org}
            </button>
          );
        })}
      </div>

      {/* Active Filter Chips Strip */}
      {hasActiveFilters && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10.5px] font-mono font-bold text-[#75645C] uppercase tracking-wider mr-1">
            Filter:
          </span>
          {selectedOrigin !== 'Semua Asal' && (
            <span className="inline-flex items-center gap-1 bg-[#26160F] text-[#FDB882] pl-3 pr-1.5 py-1 rounded-full text-[11px] font-semibold">
              Asal: {selectedOrigin}
              <button
                type="button"
                onClick={() => setSelectedOrigin('Semua Asal')}
                className="w-5 h-5 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={`Hapus filter asal ${selectedOrigin}`}
              >
                ×
              </button>
            </span>
          )}
          {filterCriteria.category !== 'Semua' && (
            <span className="inline-flex items-center gap-1 bg-[#26160F] text-[#FDB882] pl-3 pr-1.5 py-1 rounded-full text-[11px] font-semibold">
              Seduh: {filterCriteria.category}
              <button
                type="button"
                onClick={() =>
                  setFilterCriteria((prev) => ({ ...prev, category: 'Semua' }))
                }
                className="w-5 h-5 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={`Hapus filter seduh ${filterCriteria.category}`}
              >
                ×
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={resetFilter}
            className="text-[11px] text-[#C86826] hover:underline font-bold ml-auto cursor-pointer px-2 py-1"
          >
            Reset Semua
          </button>
        </div>
      )}

      {/* Catalog List (1 col mobile, 2 cols desktop) */}
      {filtered.length === 0 ? (
        <div className="ptw-surface-card rounded-[26px] p-8 text-center space-y-3">
          <Coffee className="w-10 h-10 text-[#C86826] mx-auto opacity-70" />
          <h4 className="font-serif text-base font-bold text-[#26160F]">
            Katalog Tidak Ditemukan
          </h4>
          <p className="text-xs text-[#75645C]">
            Coba kata kunci atau filter asal kopi lainnya.
          </p>
          <button
            type="button"
            onClick={resetFilter}
            className="min-h-[44px] ptw-btn-espresso text-xs font-bold px-5 py-2.5 rounded-full cursor-pointer"
          >
            Reset Semua Filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((p, idx) => {
            const isFav = favorites.includes(p.id);
            return (
              <article
                key={p.id}
                style={{ animationDelay: `${Math.min(idx, 3) * 35}ms` }}
                className="ptw-surface-card ptw-surface-card-interactive rounded-[26px] p-3.5 flex gap-3.5 group ptw-card-reveal"
              >
                <button
                  type="button"
                  onClick={() => setSelectedProductModal(p)}
                  aria-label={`Lihat detail ${p.name}`}
                  className="relative w-28 h-28 rounded-[14px] overflow-hidden bg-[#FAF7F2] shrink-0 ptw-img-frame cursor-pointer block text-left"
                >
                  <img
                    src={p.image}
                    alt={p.name}
                    className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300 ease-out"
                  />
                  <span className="absolute top-1.5 left-1.5 font-mono text-[9.5px] font-bold uppercase bg-[#26160F]/90 text-[#FDB882] px-2 py-0.5 rounded-full">
                    {p.roastLevel}
                  </span>
                </button>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-mono font-bold text-[#865225] uppercase tracking-wider truncate">
                        {p.region} • {p.altitude}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(p.id)}
                        className={`w-10 h-10 min-w-[40px] min-h-[40px] -my-1.5 -mr-1.5 rounded-full hover:bg-[#FAF7F2] flex items-center justify-center text-[#75645C] hover:text-red-500 shrink-0 cursor-pointer transition-colors ${
                          poppedFavId === p.id ? 'ptw-heart-pop' : ''
                        }`}
                        aria-label={
                          isFav
                            ? `Hapus ${p.name} dari favorit`
                            : `Simpan ${p.name} ke favorit`
                        }
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            isFav ? 'fill-red-500 text-red-500' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedProductModal(p)}
                      className="text-left w-full cursor-pointer"
                    >
                      <h4 className="font-serif text-[16px] font-bold text-[#26160F] line-clamp-1 mt-0.5 group-hover:text-[#865225] transition-colors">
                        {p.name}
                      </h4>
                    </button>

                    <p className="text-[11px] text-[#75645C] line-clamp-1 mt-0.5">
                      {p.flavorNotes.join(' · ')}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2.5 mt-2 ptw-roast-divider">
                    <div className="tabular-nums">
                      <span className="flex items-center gap-1 font-mono text-[10.5px] font-bold text-[#C86826]">
                        <Star className="w-3 h-3 fill-[#C86826]" />
                        {p.rating} · {p.scores.cuppingScore} PTS
                      </span>
                      <span className="font-serif text-[15px] font-bold text-[#26160F]">
                        Rp {p.basePrice.toLocaleString('id-ID')}{' '}
                        <span className="font-mono text-[10px] font-normal text-[#75645C]">
                          / 200G
                        </span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedProductModal(p)}
                      className="min-h-[40px] ptw-btn-espresso ptw-sheen text-white px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#FDB882]" />
                      <span className="text-white">Pilih</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
