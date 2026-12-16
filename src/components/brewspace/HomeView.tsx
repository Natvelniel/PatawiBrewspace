'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Globe,
  Coffee,
  Flower2,
  Snowflake,
  Heart,
  ShoppingBag,
  ShieldCheck,
  BookOpen,
  Sprout,
  Star,
  Plus,
} from 'lucide-react';
import {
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
    applyVoucher,
    showToast,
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
    { id: 'Single Origin', label: 'Single Origin', icon: Globe },
    { id: 'Espresso', label: 'Espresso', icon: Coffee },
    { id: 'Filter Roast', label: 'Filter Roast', icon: Flower2 },
    { id: 'Cold Brew', label: 'Cold Brew', icon: Snowflake },
  ];

  const roastPills: BrewRoastFilter[] = ['Semua', 'Light', 'Medium', 'Medium-Dark'];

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
        if (p.brewMethods && !p.brewMethods.includes(activeCat)) return false;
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
        if (filterCriteria.maxPrice === 85000 && p.basePrice > 85000) return false;
        if (
          filterCriteria.maxPrice === 100000 &&
          (p.basePrice < 85000 || p.basePrice > 100000)
        )
          return false;
        if (filterCriteria.maxPrice === 999999 && p.basePrice <= 100000) return false;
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
  }, [products, searchQuery, selectedCategory, selectedRoast, filterCriteria]);

  const handleClaimPromo = async () => {
    const res = await applyVoucher('BEANS20');
    showToast(res.message);
  };

  const hasActiveFilters =
    selectedCategory !== 'Semua' ||
    selectedRoast !== 'Semua' ||
    filterCriteria.process !== 'Semua' ||
    filterCriteria.maxPrice > 0 ||
    searchQuery.trim().length > 0;

  return (
    <div className="pb-28 md:pb-16 pt-5 space-y-6 px-4 sm:px-6 bg-transparent min-h-full font-sans">
      {storeStatus && !storeStatus.is_open && (
        <div className="bg-[#1E1916] text-[#FCFBF8] rounded-xl p-3.5 border border-[#352D28] text-xs font-medium flex items-center gap-2.5">
          <Coffee className="w-4 h-4 text-[#B85D2B] shrink-0" />
          <span>{storeStatus.closed_message}</span>
        </div>
      )}

      {/* 1. Search Input (rounded-xl) & Filter Trigger */}
      <div className="flex items-center gap-2.5 max-w-xl">
        <div className="flex-1 min-h-[44px] flex items-center bg-white rounded-xl px-3.5 py-2 border border-[#E5DFD5] focus-within:border-[#1E1916] transition-colors shadow-[0_1px_2px_rgba(30,25,22,0.04)]">
          <Search className="w-4 h-4 text-[#6E645E] mr-2.5 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari single origin, blend, atau rasa..."
            className="w-full bg-transparent text-xs text-[#1E1916] placeholder-[#6E645E] focus:outline-hidden font-sans"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-7 h-7 flex items-center justify-center text-[#6E645E] hover:text-[#1E1916] text-sm font-bold cursor-pointer rounded-lg hover:bg-[#F3EFE8]"
              aria-label="Hapus Pencarian"
            >
              ×
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowFilterModal(true)}
          className={`w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl shrink-0 cursor-pointer ${
            hasActiveFilters ? 'ptw-btn-espresso' : 'ptw-btn-surface'
          }`}
          title="Filter & Urutkan Produk"
          aria-label="Buka Filter dan Pengurutan"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>

      {/* Active Filters Bar */}
      {hasActiveFilters && (
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          <span className="text-[11px] font-medium text-[#6E645E] mr-1">
            Filter aktif:
          </span>
          {selectedCategory !== 'Semua' && (
            <span className="inline-flex items-center gap-1 bg-[#1E1916] text-[#FCFBF8] pl-2.5 pr-1.5 py-1 rounded-lg text-[11px] font-medium">
              {selectedCategory}
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('Semua');
                  setFilterCriteria((prev) => ({ ...prev, category: 'Semua' }));
                }}
                className="w-5 h-5 rounded-md hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={`Hapus filter kategori ${selectedCategory}`}
              >
                ×
              </button>
            </span>
          )}
          {selectedRoast !== 'Semua' && (
            <span className="inline-flex items-center gap-1 bg-[#1E1916] text-[#FCFBF8] pl-2.5 pr-1.5 py-1 rounded-lg text-[11px] font-medium">
              Sangrai: {selectedRoast}
              <button
                type="button"
                onClick={() => {
                  setSelectedRoast('Semua');
                  setFilterCriteria((prev) => ({ ...prev, roast: 'Semua' }));
                }}
                className="w-5 h-5 rounded-md hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={`Hapus filter sangrai ${selectedRoast}`}
              >
                ×
              </button>
            </span>
          )}
          {filterCriteria.process !== 'Semua' && (
            <span className="inline-flex items-center gap-1 bg-[#1E1916] text-[#FCFBF8] pl-2.5 pr-1.5 py-1 rounded-lg text-[11px] font-medium">
              Proses: {filterCriteria.process}
              <button
                type="button"
                onClick={() =>
                  setFilterCriteria((prev) => ({ ...prev, process: 'Semua' }))
                }
                className="w-5 h-5 rounded-md hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={`Hapus filter proses ${filterCriteria.process}`}
              >
                ×
              </button>
            </span>
          )}
          {filterCriteria.maxPrice > 0 && (
            <span className="inline-flex items-center gap-1 bg-[#1E1916] text-[#FCFBF8] pl-2.5 pr-1.5 py-1 rounded-lg text-[11px] font-medium tabular-nums">
              Harga &le; {filterCriteria.maxPrice.toLocaleString('id-ID')}
              <button
                type="button"
                onClick={() =>
                  setFilterCriteria((prev) => ({ ...prev, maxPrice: 0 }))
                }
                className="w-5 h-5 rounded-md hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label="Hapus filter rentang harga"
              >
                ×
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={resetFilter}
            className="text-[11px] text-[#B85D2B] hover:underline font-semibold ml-auto cursor-pointer px-2 py-1"
          >
            Reset Semua
          </button>
        </div>
      )}

      {/* 2. White Creamy Editorial Split Hero (zero eyebrow capsule, zero blinking dot) */}
      <section className="bg-[#F5F0E7] border border-[#E5DFD5] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="md:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
          <h1 className="font-serif font-bold text-[#1E1916] tracking-tight leading-[1.12] text-[clamp(1.75rem,3.4vw,2.75rem)]">
            Batch Sangrai Baru dari Senopati
          </h1>
          <p className="text-xs sm:text-sm text-[#5E554F] mt-3 max-w-md leading-relaxed">
            Biji kopi single origin micro-lot yang disangrai segar maksimal 7
            hari. Gunakan kupon{' '}
            <span className="font-mono font-semibold text-[#B85D2B]">
              BEANS20
            </span>{' '}
            untuk potongan langsung di keranjang.
          </p>

          <div className="mt-6 flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={handleClaimPromo}
              className="min-h-[44px] ptw-btn-espresso text-xs font-semibold px-6 py-2.5 rounded-full cursor-pointer"
            >
              Klaim Kupon BEANS20
            </button>
            <button
              type="button"
              onClick={() => setShowGrindGuide(true)}
              className="min-h-[44px] px-4 py-2.5 rounded-full text-xs font-semibold text-[#1E1916] hover:bg-[#EAE3D7] transition-colors cursor-pointer"
            >
              Panduan Gilingan
            </button>
          </div>
        </div>

        <div className="md:col-span-5 relative min-h-[210px] md:min-h-full bg-[#ECE5D9] border-t md:border-t-0 md:border-l border-[#E5DFD5]">
          <img
            src="/assets/c291c.png"
            alt="Batch Sangrai Kopi Patawi Senopati"
            fetchPriority="high"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* Quiet Utility Strip (replaces heavy bento cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-3.5 px-4 sm:px-5 bg-white border border-[#E5DFD5] rounded-2xl text-xs text-[#4A423D]">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#B85D2B] shrink-0" />
          <span>
            <strong className="font-semibold text-[#1E1916]">Sangrai Maks. 7 Hari</strong>{' '}
            dengan katup satu arah
          </span>
        </div>
        <div className="flex items-center gap-2.5 sm:border-l sm:border-[#E5DFD5] sm:pl-4">
          <BookOpen className="w-4 h-4 text-[#B85D2B] shrink-0" />
          <span>
            <strong className="font-semibold text-[#1E1916]">Giling Sesuai Alat Seduh</strong>{' '}
            (V60, Espresso, Tubruk)
          </span>
        </div>
        <div className="flex items-center gap-2.5 sm:border-l sm:border-[#E5DFD5] sm:pl-4">
          <Sprout className="w-4 h-4 text-[#B85D2B] shrink-0" />
          <span>
            <strong className="font-semibold text-[#1E1916]">40+ Petani Lokal</strong>{' '}
            dari Gayo hingga Flores
          </span>
        </div>
      </div>

      {/* 3. Kategori Metode Seduh (rounded-xl) */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="font-serif text-[19px] font-bold text-[#1E1916]">
              Metode Seduh
            </h2>
            <p className="text-xs text-[#6E645E]">
              Pilih berdasarkan profil rasa dan alat seduh Anda
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className="text-xs font-semibold text-[#B85D2B] hover:underline cursor-pointer min-h-[44px] flex items-center px-2"
          >
            Lihat Semua
          </button>
        </div>

        <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-2 px-2 py-2.5 -my-1.5">
          {categories.map((cat) => {
            const Icon = cat.icon;
            const isSelected = selectedCategory === cat.id;
            const count = products.filter((p) =>
              p.brewMethods.includes(cat.id),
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
                className={`shrink-0 min-h-[44px] flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                  isSelected ? 'ptw-btn-espresso' : 'ptw-btn-surface'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    isSelected ? 'text-[#FCFBF8]' : 'text-[#6E645E]'
                  }`}
                />
                <span className="whitespace-nowrap">{cat.label}</span>
                <span
                  className={`font-mono text-[10.5px] tabular-nums ${
                    isSelected ? 'text-[#CFC5B7]' : 'text-[#6E645E]'
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Filter Profil Sangrai */}
      <div>
        <span className="text-xs font-medium text-[#6E645E] block mb-1.5">
          Profil Sangrai
        </span>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-2 px-2 py-2.5 -my-1.5">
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
                className={`shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer flex items-center justify-center ${
                  isSelected ? 'ptw-btn-espresso' : 'ptw-btn-surface'
                }`}
              >
                {roast === 'Semua' ? 'Semua Sangrai' : roast}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Grid Produk Concentric Editorial (rounded-2xl + rounded-[10px]) */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="font-serif text-[19px] font-bold text-[#1E1916]">
            Koleksi Biji Kopi
          </h3>
          <span className="text-xs font-mono text-[#6E645E] tabular-nums">
            {catalogLoading ? 'Memuat...' : `${filteredProducts.length} Varian`}
          </span>
        </div>

        {catalogLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {[0, 1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="ptw-surface-card rounded-2xl p-3 space-y-3"
              >
                <div className="aspect-[4/5] w-full rounded-[10px] ptw-shimmer" />
                <div className="h-3 w-1/2 rounded-md ptw-shimmer" />
                <div className="h-4 w-5/6 rounded-md ptw-shimmer" />
                <div className="h-9 w-full rounded-full ptw-shimmer" />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="ptw-surface-card rounded-2xl p-8 text-center space-y-3">
            <Coffee className="w-9 h-9 text-[#6E645E] mx-auto" />
            <h4 className="font-serif text-base font-bold text-[#1E1916]">
              Tidak Ada Kopi yang Cocok
            </h4>
            <p className="text-xs text-[#6E645E] max-w-xs mx-auto">
              Coba sesuaikan filter metode seduh atau profil sangrai Anda.
            </p>
            <button
              type="button"
              onClick={resetFilter}
              className="min-h-[44px] ptw-btn-espresso text-xs font-semibold px-5 py-2.5 rounded-full cursor-pointer"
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
                  className="ptw-surface-card ptw-surface-card-interactive rounded-2xl p-3 flex flex-col justify-between group ptw-card-reveal"
                >
                  <div className="relative mb-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedProductModal(p)}
                      aria-label={`Lihat detail ${p.name}`}
                      className="relative aspect-[4/5] w-full rounded-[10px] overflow-hidden bg-[#F5F0E7] ptw-img-frame block cursor-pointer"
                    >
                      <img
                        src={p.image}
                        alt={p.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300 ease-out"
                      />
                    </button>
                    <span className="pointer-events-none absolute top-2 left-2 text-[10.5px] font-medium bg-white/92 text-[#1E1916] border border-[#E5DFD5] px-2.5 py-0.5 rounded-lg backdrop-blur-xs whitespace-nowrap">
                      {p.roastLevel}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(p.id)}
                      className={`absolute top-2 right-2 w-10 h-10 min-w-[40px] min-h-[40px] rounded-full ptw-btn-orb text-[#6E645E] hover:text-[#B85D2B] flex items-center justify-center cursor-pointer ${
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
                          isFav ? 'fill-[#B85D2B] text-[#B85D2B]' : ''
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex-1 flex flex-col">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[#6E645E]">
                      <span className="truncate pr-1">{p.region}</span>
                      <span className="flex items-center gap-0.5 text-[#1E1916] shrink-0 font-mono font-semibold tabular-nums">
                        <Star className="w-3 h-3 fill-[#B85D2B] text-[#B85D2B]" />
                        {p.rating}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedProductModal(p)}
                      className="text-left w-full cursor-pointer mt-1"
                    >
                      <h4 className="font-serif text-[15px] sm:text-[16px] font-bold text-[#1E1916] line-clamp-2 min-h-[2.5rem] leading-snug group-hover:text-[#B85D2B] transition-colors">
                        {p.name}
                      </h4>
                    </button>

                    <p className="text-[11px] text-[#6E645E] mt-1 mb-3 line-clamp-1 leading-relaxed">
                      {p.flavorNotes.join(' · ')}
                    </p>

                    <div className="mt-auto flex items-center justify-between gap-2 pt-2.5 border-t border-[#EFEAE1]">
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] text-[#6E645E] block leading-tight">
                          200g
                        </span>
                        <span className="font-serif text-[15px] font-bold text-[#1E1916] leading-tight tabular-nums">
                          Rp {p.basePrice.toLocaleString('id-ID')}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedProductModal(p)}
                        className="w-11 h-11 sm:w-auto sm:h-9 sm:px-3.5 min-w-[44px] min-h-[36px] rounded-full ptw-btn-espresso flex items-center justify-center gap-1 text-xs font-semibold cursor-pointer shrink-0"
                        title="Pilih Varian & Tambah"
                        aria-label={`Pilih varian ${p.name}`}
                      >
                        <ShoppingBag className="w-4 h-4 sm:hidden text-[#FCFBF8]" />
                        <Plus className="hidden sm:inline w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Pilih</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* 6. Quiet Editorial Storytelling Strip */}
      <section className="bg-[#F5F0E7] border border-[#E5DFD5] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <span className="text-[11px] font-semibold text-[#B85D2B]">
            Direct Trade Nusantara
          </span>
          <h3 className="font-serif text-[18px] font-bold text-[#1E1916] leading-snug">
            Dari Petani Lokal Langsung ke Cangkir Anda
          </h3>
          <p className="text-xs text-[#4A423D] leading-relaxed">
            Patawi Coffee bermitra langsung dengan lebih dari 40 keluarga petani
            kopi di Gayo, Toraja, Kintamani, dan Flores dengan harga panen yang
            adil serta sangrai mikro setiap minggu.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('catalog')}
          className="shrink-0 min-h-[44px] ptw-btn-surface text-[#1E1916] text-xs font-semibold px-5 py-2.5 rounded-full cursor-pointer"
        >
          Jelajahi Katalog
        </button>
      </section>
    </div>
  );
};
