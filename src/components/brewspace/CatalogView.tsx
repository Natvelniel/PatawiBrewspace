'use client';

import React, { useMemo } from 'react';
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
    <div className="pb-24 pt-4 space-y-4 px-4 sm:px-6 bg-[#FAF7F2] min-h-full font-sans">
      <div className="flex items-center gap-2.5">
        <div className="flex-1 min-h-[44px] flex items-center bg-white rounded-2xl px-4 py-2 border border-[#ECE4DA] shadow-[0_2px_8px_rgba(22,12,7,0.04)] focus-within:border-[#26160F] transition-colors rim-light">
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
          className={`w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl border transition-all shrink-0 cursor-pointer active:scale-95 ${
            hasActiveFilters
              ? 'bg-[#26160F] text-[#FDB882] border-[#26160F] shadow-sm rim-light'
              : 'bg-white hover:bg-[#F4EFE9] border-[#ECE4DA] text-[#5C4D46] shadow-xs depth-card'
          }`}
          title="Filter & Urutkan Katalog"
          aria-label="Buka Filter dan Pengurutan Katalog"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>

      {/* Origin Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {origins.map((org) => {
          const isSelected = selectedOrigin === org;
          return (
            <button
              key={org}
              type="button"
              onClick={() => setSelectedOrigin(org)}
              className={`shrink-0 min-h-[38px] px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
                isSelected
                  ? 'bg-[#26160F] text-[#FDB882] shadow-xs'
                  : 'bg-white text-[#5C4D46] border border-[#ECE4DA] hover:bg-[#F4EFE9]'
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
          <span className="text-[10.5px] font-bold text-[#75645C] uppercase tracking-wider mr-1">
            Filter:
          </span>
          {selectedOrigin !== 'Semua Asal' && (
            <span className="inline-flex items-center gap-1 bg-[#26160F] text-[#FDB882] px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold">
              Asal: {selectedOrigin}
              <button
                type="button"
                onClick={() => setSelectedOrigin('Semua Asal')}
                className="hover:text-white cursor-pointer ml-0.5"
              >
                ×
              </button>
            </span>
          )}
          {filterCriteria.category !== 'Semua' && (
            <span className="inline-flex items-center gap-1 bg-[#26160F] text-[#FDB882] px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold">
              Seduh: {filterCriteria.category}
              <button
                type="button"
                onClick={() =>
                  setFilterCriteria((prev) => ({ ...prev, category: 'Semua' }))
                }
                className="hover:text-white cursor-pointer ml-0.5"
              >
                ×
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={resetFilter}
            className="text-[10.5px] text-[#C86826] hover:underline font-bold ml-auto cursor-pointer"
          >
            Reset Semua
          </button>
        </div>
      )}

      {/* Catalog List (1 col mobile, 2 cols desktop) */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 border border-[#ECE4DA] text-center space-y-3 depth-card">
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
            className="min-h-[44px] bg-[#26160F] text-[#FDB882] text-xs font-bold px-5 py-2.5 rounded-xl cursor-pointer"
          >
            Reset Semua Filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((p) => {
            const isFav = favorites.includes(p.id);
            return (
              <div
                key={p.id}
                onClick={() => setSelectedProductModal(p)}
                className="bg-white rounded-3xl border border-[#ECE4DA] p-3.5 depth-card depth-card-hover rim-light flex gap-3.5 cursor-pointer"
              >
                <div className="relative w-28 h-28 rounded-2xl overflow-hidden bg-[#FAF7F2] shrink-0 border border-[#ECE4DA]">
                  <img
                    src={p.image}
                    alt={p.name}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-1.5 left-1.5 text-[9px] font-bold bg-[#26160F]/90 text-[#FDB882] px-1.5 py-0.5 rounded-md">
                    {p.roastLevel}
                  </span>
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-[#865225] uppercase tracking-wider truncate">
                        {p.region} • {p.altitude}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleFavorite(p.id);
                        }}
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[#75645C] hover:text-red-500 shrink-0"
                        aria-label="Simpan Favorit"
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            isFav ? 'fill-red-500 text-red-500' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <h4 className="font-serif text-[16px] font-bold text-[#26160F] line-clamp-1 mt-0.5">
                      {p.name}
                    </h4>

                    <p className="text-[11px] text-[#75645C] line-clamp-1 mt-0.5">
                      {p.flavorNotes.join(', ')}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 mt-2 border-t border-[#F4EFE9]">
                    <div>
                      <span className="flex items-center gap-1 text-[10.5px] font-bold text-[#C86826]">
                        <Star className="w-3 h-3 fill-[#C86826]" />
                        {p.rating} • Cupping {p.scores.cuppingScore}
                      </span>
                      <span className="font-serif text-[15px] font-bold text-[#26160F]">
                        Rp {p.basePrice.toLocaleString('id-ID')}{' '}
                        <span className="text-[10px] font-sans font-normal text-[#75645C]">
                          / 200g
                        </span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedProductModal(p);
                      }}
                      className="min-h-[38px] bg-[#26160F] hover:bg-[#C86826] text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#FDB882]" /> Pilih
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
