'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Flame,
  Coffee,
  Heart,
  ShoppingBag,
  Award,
  ArrowRight,
  ShieldCheck,
  BookOpen,
  Star,
  Plus,
} from 'lucide-react';
import {
  getNormalizedPricePerKg,
  matchesProductCategory,
  useBrewSpace,
  type BrewRoastFilter,
} from '@/context/BrewSpaceProvider';

export const HomeView: React.FC = () => {
  const {
    searchQuery,
    setSearchQuery,
    selectedRoast,
    setSelectedRoast,
    selectedCategory,
    setSelectedCategory,
    setSelectedProductModal,
    setShowGrindGuide,
    favorites,
    toggleFavorite,
    setActiveTab,
    setShowFilterModal,
    filterCriteria,
    setFilterCriteria,
    resetFilter,
    products,
    storeStatus,
    catalogLoading,
  } = useBrewSpace();

  const [poppedFavId, setPoppedFavId] = useState<string | null>(null);
  const popTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleToggleFavorite = (productId: string) => {
    setPoppedFavId(productId);
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    popTimerRef.current = setTimeout(() => setPoppedFavId(null), 260);
    void toggleFavorite(productId);
  };

  const categories = [
    {
      id: 'Premium Espresso Blend',
      label: 'Premium Espresso Blend',
      vibe: 'Rich & Balanced',
      icon: Award,
    },
    {
      id: 'Komersial Espresso Blend',
      label: 'Komersial Espresso Blend',
      vibe: 'Bold & Creamy',
      icon: Flame,
    },
    {
      id: 'Robusta',
      label: 'Robusta',
      vibe: 'Temanggung & Komersial',
      icon: Coffee,
    },
  ];

  const roastPills: BrewRoastFilter[] = ['Semua', 'Medium', 'Medium-Dark'];

  const filteredProducts = useMemo(() => {
    const list = products.filter((p) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchRegion = p.region.toLowerCase().includes(q);
        const matchNotes = p.flavorNotes.some((n) => n.toLowerCase().includes(q));
        if (!matchName && !matchRegion && !matchNotes) return false;
      }
      const activeCat =
        filterCriteria.category !== 'Semua'
          ? filterCriteria.category
          : selectedCategory;
      if (activeCat !== 'Semua') {
        if (!matchesProductCategory(p, activeCat)) return false;
      }
      const activeRoast =
        filterCriteria.roast !== 'Semua' ? filterCriteria.roast : selectedRoast;
      if (activeRoast !== 'Semua') {
        if (activeRoast === 'Light' && !p.roastLevel.includes('Light')) return false;
        if (
          activeRoast === 'Medium' &&
          p.roastLevel !== 'Medium' &&
          p.roastLevel !== 'Light-Med'
        )
          return false;
        if (activeRoast === 'Medium-Dark' && p.roastLevel !== 'Medium-Dark')
          return false;
      }
      if (filterCriteria.process !== 'Semua' && p.process !== filterCriteria.process) {
        return false;
      }
      if (filterCriteria.maxPrice > 0) {
        const perKg = getNormalizedPricePerKg(p);
        if (filterCriteria.maxPrice === 250000 && perKg > 250000) return false;
        if (
          filterCriteria.maxPrice === 350000 &&
          (perKg <= 250000 || perKg > 350000)
        )
          return false;
        if (filterCriteria.maxPrice === 999999 && perKg <= 350000) return false;
      }
      return true;
    });

    if (filterCriteria.sortBy === 'rating') {
      list.sort((a, b) => b.rating - a.rating);
    } else if (filterCriteria.sortBy === 'price-asc') {
      list.sort(
        (a, b) => getNormalizedPricePerKg(a) - getNormalizedPricePerKg(b),
      );
    } else if (filterCriteria.sortBy === 'price-desc') {
      list.sort(
        (a, b) => getNormalizedPricePerKg(b) - getNormalizedPricePerKg(a),
      );
    } else if (filterCriteria.sortBy === 'cupping') {
      list.sort((a, b) => b.scores.cuppingScore - a.scores.cuppingScore);
    }

    return list;
  }, [products, searchQuery, selectedCategory, selectedRoast, filterCriteria]);

  const handleBrowseCatalog = () => {
    setActiveTab('catalog');
  };

  const hasActiveFilters =
    selectedCategory !== 'Semua' ||
    selectedRoast !== 'Semua' ||
    filterCriteria.process !== 'Semua' ||
    filterCriteria.maxPrice > 0 ||
    searchQuery.trim().length > 0;

  return (
    <div className="pb-28 md:pb-16 pt-4 space-y-6 px-4 sm:px-6 bg-transparent min-h-full font-sans">
      {storeStatus && !storeStatus.is_open && (
        <div className="ptw-surface-espresso text-[#FDB882] rounded-2xl p-3.5 text-xs font-semibold flex items-center gap-2.5">
          <Flame className="w-4 h-4 text-[#C86826] shrink-0" />
          <span>{storeStatus.closed_message}</span>
        </div>
      )}

      {/* 1. Compact Ergonomic Search Bar & Filter Trigger */}
      <div className="flex items-center gap-2.5 max-w-2xl">
        <div className="flex-1 min-h-[44px] flex items-center ptw-surface-card rounded-full px-4 py-2 focus-within:border-[#26160F] transition-colors">
          <Search className="w-4 h-4 text-[#75645C] mr-2.5 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari single origin, blend, atau rasa..."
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
          title="Filter & Urutkan Produk"
          aria-label="Buka Filter dan Pengurutan"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>

      {/* Active Filters Pill Bar */}
      {hasActiveFilters && (
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          <span className="text-[10.5px] font-mono font-bold text-[#75645C] uppercase tracking-wider mr-1">
            Filter:
          </span>
          {selectedCategory !== 'Semua' && (
            <span className="inline-flex items-center gap-1 bg-[#26160F] text-[#FDB882] pl-3 pr-1.5 py-1 rounded-full text-[11px] font-semibold shadow-xs">
              {selectedCategory}
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('Semua');
                  setFilterCriteria((prev) => ({ ...prev, category: 'Semua' }));
                }}
                className="w-5 h-5 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={`Hapus filter kategori ${selectedCategory}`}
              >
                ×
              </button>
            </span>
          )}
          {selectedRoast !== 'Semua' && (
            <span className="inline-flex items-center gap-1 bg-[#26160F] text-[#FDB882] pl-3 pr-1.5 py-1 rounded-full text-[11px] font-semibold shadow-xs">
              Sangrai: {selectedRoast}
              <button
                type="button"
                onClick={() => {
                  setSelectedRoast('Semua');
                  setFilterCriteria((prev) => ({ ...prev, roast: 'Semua' }));
                }}
                className="w-5 h-5 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={`Hapus filter sangrai ${selectedRoast}`}
              >
                ×
              </button>
            </span>
          )}
          {filterCriteria.process !== 'Semua' && (
            <span className="inline-flex items-center gap-1 bg-[#26160F] text-[#FDB882] pl-3 pr-1.5 py-1 rounded-full text-[11px] font-semibold shadow-xs">
              Proses: {filterCriteria.process}
              <button
                type="button"
                onClick={() =>
                  setFilterCriteria((prev) => ({ ...prev, process: 'Semua' }))
                }
                className="w-5 h-5 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={`Hapus filter proses ${filterCriteria.process}`}
              >
                ×
              </button>
            </span>
          )}
          {filterCriteria.maxPrice > 0 && (
            <span className="inline-flex items-center gap-1 bg-[#26160F] text-[#FDB882] pl-3 pr-1.5 py-1 rounded-full text-[11px] font-semibold shadow-xs tabular-nums">
              Harga/kg &le; {filterCriteria.maxPrice.toLocaleString('id-ID')}
              <button
                type="button"
                onClick={() =>
                  setFilterCriteria((prev) => ({ ...prev, maxPrice: 0 }))
                }
                className="w-5 h-5 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label="Hapus filter rentang harga"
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

      {/* 2. Desktop Bento Hero + Stacked Roast Log & Grind Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 relative overflow-hidden rounded-[26px] ptw-surface-espresso text-white p-6 sm:p-8 min-h-[236px] lg:min-h-[292px] flex flex-col justify-between group">
          <div className="absolute right-0 top-0 bottom-0 w-[60%] opacity-50 mix-blend-screen pointer-events-none overflow-hidden">
            <img
              src="/assets/c291c.png"
              alt="Artisan Roasting"
              className="w-full h-full object-cover object-left ptw-hero-drift"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-[#1A0E08] via-[#1A0E08]/85 to-transparent pointer-events-none" />

          <div className="relative z-10 max-w-[85%] sm:max-w-[66%] space-y-2">
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-widest text-[#F6D2AF]/85 block">
              PURWOKERTO UTARA, BANYUMAS · FRESH ROAST
            </span>
            <h1 className="font-serif font-bold text-white tracking-tight leading-[1.1] text-[clamp(1.65rem,3.2vw,2.75rem)]">
              Sangrai Segar Mingguan
            </h1>
            <p className="text-xs sm:text-sm text-[#E5D7CE] leading-relaxed line-clamp-2 max-w-md">
              Espresso blend premium, komersial, dan robusta pilihan yang
              disangrai segar setiap minggu. Free sampling tersedia di toko
              Purwokerto Utara.
            </p>
          </div>

          <div className="relative z-10 flex items-center gap-2.5 mt-5 flex-wrap">
            <button
              type="button"
              onClick={handleBrowseCatalog}
              className="min-h-[44px] ptw-btn-crema text-xs font-semibold px-5 py-2.5 rounded-full inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Jelajahi Katalog</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
            </button>
            <span className="font-mono text-[11px] font-semibold bg-white/10 text-[#F6D2AF] px-3.5 py-2.5 rounded-full border border-white/15">
              WA: +62 813 2755 9999
            </span>
          </div>
        </div>

        {/* Right Bento Stack */}
        <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5">
          <div className="ptw-surface-card rounded-[24px] p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#FDF3EB] text-[#C86826] shrink-0 border border-[#DFB995] flex items-center justify-center shadow-2xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#865225] block">
                PURWOKERTO UTARA • MAKS. 7 HARI
              </span>
              <h2 className="font-serif text-[15px] font-bold text-[#26160F] mt-0.5 leading-snug">
                Jaminan Sangrai Segar
              </h2>
              <p className="text-[11px] text-[#75645C] mt-0.5 line-clamp-2">
                Dikemas dengan katup satu arah tepat setelah fase resting optimal.
              </p>
            </div>
          </div>

          <div className="ptw-surface-card rounded-[24px] p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#26160F] text-[#FDB882] flex items-center justify-center shrink-0 border border-[#4D2E20] shadow-xs">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#865225] block">
                  CUSTOM GRINDING
                </span>
                <h3 className="text-xs font-bold text-[#26160F] truncate mt-0.5">
                  Bingung Pilih Gilingan?
                </h3>
                <p className="text-[11px] text-[#75645C] truncate">
                  Cek panduan V60, Espresso, &amp; Cold Brew
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGrindGuide(true)}
              className="shrink-0 min-h-[40px] ptw-btn-surface text-xs font-bold text-[#26160F] px-3.5 py-2 rounded-full cursor-pointer"
            >
              Panduan
            </button>
          </div>
        </div>
      </div>

      {/* Live Roastery Ticker Strip */}
      <div className="ptw-surface-espresso rounded-full py-2 px-3 overflow-hidden ptw-marquee-wrap">
        <div className="ptw-marquee-track font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#FDB882] flex items-center whitespace-nowrap">
          {[0, 1].map((dup) => (
            <div
              key={dup}
              aria-hidden={dup === 1 || undefined}
              className="flex items-center gap-5 pr-5"
            >
              <span className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C86826]" />
                ROASTED IN PURWOKERTO UTARA
              </span>
              <span className="text-[#865225]">•</span>
              <span>FRESH ROAST WEEKLY</span>
              <span className="text-[#865225]">•</span>
              <span>MAX 7 DAYS FRESH</span>
              <span className="text-[#865225]">•</span>
              <span>DIRECT TRADE 40+ FARMERS</span>
              <span className="text-[#865225]">•</span>
              <span>FREE CUSTOM GRIND</span>
              <span className="text-[#865225]">•</span>
              <span>CUPPING 85+ PTS</span>
              <span className="text-[#865225]">•</span>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Kategori Metode Seduh (dengan Gen-Z Vibe Cue) */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-serif text-[19px] font-bold text-[#26160F]">
              Pilih Vibe Seduhanmu
            </h3>
            <p className="text-xs text-[#75645C]">
              Filter cepat sesuai karakter rasa favoritmu
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className="text-xs font-bold text-[#865225] hover:text-[#26160F] cursor-pointer min-h-[44px] flex items-center gap-1 px-2"
          >
            <span>Lihat Semua</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-2 px-2 py-3 -my-2">
          {categories.map((cat) => {
            const Icon = cat.icon;
            const isSelected = selectedCategory === cat.id;
            const count = products.filter((p) =>
              matchesProductCategory(p, cat.id),
            ).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  const next = isSelected ? 'Semua' : cat.id;
                  setSelectedCategory(next);
                  setFilterCriteria((prev) => ({ ...prev, category: next }));
                }}
                className={`shrink-0 min-h-[54px] flex items-center gap-3 px-4 py-2.5 rounded-full cursor-pointer ${
                  isSelected ? 'ptw-btn-espresso' : 'ptw-btn-surface'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'bg-white/12 text-[#FDB882]'
                      : 'bg-[#FAF7F2] text-[#865225]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <span className="text-xs font-bold whitespace-nowrap block leading-tight">
                    {cat.label}{' '}
                    <span
                      className={`font-mono text-[10px] ${
                        isSelected ? 'text-[#FDB882]/80' : 'text-[#865225]'
                      }`}
                    >
                      ({count})
                    </span>
                  </span>
                  <span
                    className={`text-[10.5px] whitespace-nowrap block ${
                      isSelected ? 'text-[#E5D7CE]' : 'text-[#75645C]'
                    }`}
                  >
                    {cat.vibe}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Filter Profil Sangrai */}
      <div>
        <span className="text-[11px] font-mono font-bold text-[#75645C] tracking-wider uppercase block mb-2">
          Profil Sangrai:
        </span>
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar -mx-2 px-2 py-3 -my-2">
          {roastPills.map((roast) => {
            const isSelected = selectedRoast === roast;
            return (
              <button
                key={roast}
                type="button"
                onClick={() => {
                  const next = isSelected && roast !== 'Semua' ? 'Semua' : roast;
                  setSelectedRoast(next);
                  setFilterCriteria((prev) => ({ ...prev, roast: next }));
                }}
                className={`shrink-0 min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold cursor-pointer flex items-center justify-center ${
                  isSelected ? 'ptw-btn-espresso' : 'ptw-btn-surface'
                }`}
              >
                {roast === 'Semua' ? 'Semua Sangrai' : roast}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Grid Produk Concentric Editorial (4:5) */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <h3 className="font-serif text-[19px] font-bold text-[#26160F]">
              Koleksi Biji Kopi
            </h3>
            <span className="w-2 h-2 rounded-full bg-[#C86826]" />
          </div>
          <span className="text-xs font-mono text-[#75645C] font-semibold tabular-nums">
            {catalogLoading ? 'Memuat...' : `${filteredProducts.length} Varian`}
          </span>
        </div>

        {catalogLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {[0, 1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="ptw-surface-card rounded-[26px] p-3 space-y-3"
              >
                <div className="aspect-[4/5] w-full rounded-[14px] ptw-shimmer" />
                <div className="h-3 w-1/2 rounded-full ptw-shimmer" />
                <div className="h-4 w-5/6 rounded-full ptw-shimmer" />
                <div className="h-9 w-full rounded-full ptw-shimmer" />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="ptw-surface-card rounded-[26px] p-8 text-center space-y-3">
            <Coffee className="w-10 h-10 text-[#C86826] mx-auto opacity-70" />
            <h4 className="font-serif text-base font-bold text-[#26160F]">
              Tidak Ada Kopi yang Cocok
            </h4>
            <p className="text-xs text-[#75645C] max-w-xs mx-auto">
              Coba sesuaikan filter metode seduh atau profil sangrai Anda.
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
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {filteredProducts.map((p, idx) => {
              const isFav = favorites.includes(p.id);
              return (
                <article
                  key={p.id}
                  style={{ animationDelay: `${Math.min(idx, 3) * 35}ms` }}
                  className="ptw-surface-card ptw-surface-card-interactive rounded-[26px] p-3 flex flex-col justify-between group ptw-card-reveal"
                >
                  <div className="relative mb-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedProductModal(p)}
                      aria-label={`Lihat detail ${p.name}`}
                      className="relative aspect-[4/5] w-full rounded-[14px] overflow-hidden bg-[#FAF7F2] ptw-img-frame block cursor-pointer"
                    >
                      <img
                        src={p.image}
                        alt={p.name}
                        className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300 ease-out"
                      />
                    </button>
                    <span className="pointer-events-none absolute top-2.5 left-2.5 font-mono text-[10px] font-bold uppercase tracking-wider bg-[#26160F]/90 text-[#FDB882] px-2.5 py-0.5 rounded-full backdrop-blur-xs whitespace-nowrap shadow-xs">
                      {p.roastLevel}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(p.id)}
                      className={`absolute top-2 right-2 w-10 h-10 min-w-[40px] min-h-[40px] rounded-full ptw-btn-orb text-[#5C4D46] hover:text-red-500 flex items-center justify-center cursor-pointer ${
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

                  <div className="flex-1 flex flex-col">
                    <div className="flex items-center justify-between text-[10.5px] font-mono font-bold text-[#865225]">
                      <span className="truncate uppercase tracking-wider pr-1">
                        {p.region}
                      </span>
                      <span className="flex items-center gap-0.5 text-[#C86826] shrink-0 font-bold ml-auto text-[11px] tabular-nums">
                        <Star className="w-3 h-3 fill-[#C86826]" />
                        {p.rating}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedProductModal(p)}
                      className="text-left w-full cursor-pointer mt-1"
                    >
                      <h4 className="font-serif text-[15px] sm:text-[16px] font-bold text-[#26160F] line-clamp-2 min-h-[2.5rem] leading-snug group-hover:text-[#865225] transition-colors">
                        {p.name}
                      </h4>
                    </button>

                    <p className="text-[11px] text-[#75645C] mt-1 mb-3 line-clamp-1 leading-relaxed">
                      {p.flavorNotes.join(' · ')}
                    </p>

                    <div className="mt-auto flex items-center justify-between gap-2 pt-2.5 ptw-roast-divider">
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] text-[#75645C] block leading-tight">
                          {p.baseWeightLabel}
                        </span>
                        <span className="font-serif text-[15px] font-bold text-[#26160F] leading-tight tabular-nums">
                          Rp {p.basePrice.toLocaleString('id-ID')}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedProductModal(p)}
                        className="w-11 h-11 sm:w-auto sm:h-10 sm:px-4 min-w-[44px] min-h-[40px] rounded-full ptw-btn-espresso flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0"
                        title="Pilih Varian & Tambah"
                        aria-label={`Pilih varian ${p.name}`}
                      >
                        <ShoppingBag className="w-4 h-4 sm:hidden text-[#FCFBF8]" />
                        <Plus className="hidden sm:inline w-3.5 h-3.5 text-[#F6D2AF]" />
                        <span className="hidden sm:inline text-[#FCFBF8]">Pilih</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* 6. Storytelling Roastery Card */}
      <div className="ptw-surface-card rounded-[26px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#865225] uppercase tracking-wider">
            <Award className="w-4 h-4 text-[#C86826]" />
            Direct Trade &amp; Berkelanjutan
          </div>
          <h3 className="font-serif text-[18px] font-bold text-[#26160F] leading-snug">
            Dari Petani Lokal Langsung ke Cangkir Anda
          </h3>
          <p className="text-xs text-[#5C4D46] leading-relaxed">
            Patawi Coffee bermitra langsung dengan petani kopi pilihan dengan
            sangrai segar setiap minggu di Purwokerto Utara, Banyumas.{' '}
            <span className="italic font-semibold text-[#26160F]">
              Free sampling bisa datang ke toko kami
            </span>{' '}
            di Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab. Banyumas
            53171 (WA +62 813 2755 9999).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('catalog')}
          className="shrink-0 min-h-[44px] ptw-btn-surface text-[#26160F] text-xs font-bold px-5 py-2.5 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>Jelajahi Katalog</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
