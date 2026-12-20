'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Flame,
  Coffee,
  Award,
  ArrowRight,
  ShieldCheck,
  BookOpen,
  X,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import {
  getNormalizedPricePerKg,
  matchesProductCategory,
  useBrewSpace,
  type BrewRoastFilter,
} from '@/context/BrewSpaceProvider';
import { ProductGridCard } from './ProductGridCard';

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
    catalogError,
    refreshCatalog,
    isMemberActive,
  } = useBrewSpace();

  const [poppedFavId, setPoppedFavId] = useState<string | null>(null);
  const popTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleToggleFavorite = (productId: string) => {
    setPoppedFavId(productId);
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    popTimerRef.current = setTimeout(() => setPoppedFavId(null), 240);
    void toggleFavorite(productId);
  };

  const categories = [
    {
      id: 'Premium Espresso Blend',
      label: 'Premium Espresso Blend',
      note: 'Fijne Dag · 200g, 500g, 1kg',
      icon: Award,
    },
    {
      id: 'Komersial Espresso Blend',
      label: 'Komersial Espresso Blend',
      note: 'Mazzel Dragger · khusus 1kg',
      icon: Flame,
    },
    {
      id: 'Robusta',
      label: 'Robusta',
      note: 'Temanggung & Komersial',
      icon: Coffee,
    },
  ];

  const roastPills: BrewRoastFilter[] = ['Semua', 'Medium', 'Medium-Dark'];

  const activeCategory =
    filterCriteria.category !== 'Semua'
      ? filterCriteria.category
      : selectedCategory;
  const activeRoast =
    filterCriteria.roast !== 'Semua' ? filterCriteria.roast : selectedRoast;

  const filteredProducts = useMemo(() => {
    const list = products.filter((p) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchRegion = p.region.toLowerCase().includes(q);
        const matchNotes = p.flavorNotes.some((n) => n.toLowerCase().includes(q));
        if (!matchName && !matchRegion && !matchNotes) return false;
      }
      if (activeCategory !== 'Semua' && !matchesProductCategory(p, activeCategory)) {
        return false;
      }
      if (activeRoast !== 'Semua') {
        if (activeRoast === 'Light' && !p.roastLevel.includes('Light')) return false;
        if (
          activeRoast === 'Medium' &&
          p.roastLevel !== 'Medium' &&
          p.roastLevel !== 'Light-Med'
        ) {
          return false;
        }
        if (activeRoast === 'Medium-Dark' && p.roastLevel !== 'Medium-Dark') {
          return false;
        }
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
  }, [products, searchQuery, activeCategory, activeRoast, filterCriteria]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    activeCategory !== 'Semua' ||
    activeRoast !== 'Semua' ||
    filterCriteria.process !== 'Semua' ||
    filterCriteria.maxPrice > 0;

  // Curated 3x2 grid when browsing unfiltered on Home to keep desktop balanced.
  const displayedProducts = useMemo(() => {
    if (hasActiveFilters || filteredProducts.length <= 6) {
      return filteredProducts;
    }
    const picks: typeof filteredProducts = [];
    const fijne = filteredProducts.filter((p) =>
      matchesProductCategory(p, 'Premium Espresso Blend'),
    );
    const mazzel = filteredProducts.filter((p) =>
      matchesProductCategory(p, 'Komersial Espresso Blend'),
    );
    const robusta = filteredProducts.filter((p) =>
      matchesProductCategory(p, 'Robusta'),
    );
    picks.push(...fijne.slice(0, 2), ...mazzel.slice(0, 2), ...robusta.slice(0, 2));
    if (picks.length < 6) {
      for (const p of filteredProducts) {
        if (!picks.some((item) => item.id === p.id)) {
          picks.push(p);
        }
        if (picks.length >= 6) break;
      }
    }
    return picks;
  }, [filteredProducts, hasActiveFilters]);

  const showCatalogCta = !hasActiveFilters && products.length > 6;

  return (
    <div className="px-4 sm:px-6 pt-4 pb-8 space-y-6 font-sans">
      {storeStatus && !storeStatus.is_open && (
        <div
          role="alert"
          className="rounded-[16px] bg-[var(--color-danger-bg)] border border-[var(--color-danger)]/30 px-4 py-3 text-sm text-[var(--color-danger)]"
        >
          <p className="font-semibold">Toko sedang tutup sementara.</p>
          {storeStatus.closed_message && (
            <p className="text-xs mt-0.5">{storeStatus.closed_message}</p>
          )}
        </div>
      )}

      {isMemberActive && (
        <div className="rounded-[16px] bg-[var(--color-bg-anchor)] text-[var(--color-text-on-anchor)] px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--ptw-gold-200)]">
            Harga Member B2B Aktif
          </span>
          <span className="text-[#EFE4DA]">
            Seluruh harga katalog otomatis menampilkan tarif member Anda.
          </span>
        </div>
      )}

      {/* Full-width Search & Filter Rail */}
      <div className="flex items-center gap-2.5 w-full">
        <div className="flex-1 min-h-[46px] flex items-center ptw-surface-card rounded-full px-4 focus-within:ring-2 focus-within:ring-[var(--color-accent)] transition-shadow">
          <label htmlFor="home-search-input" className="sr-only">
            Cari biji kopi, lini blend, atau catatan rasa
          </label>
          <Search
            className="w-4 h-4 text-[var(--color-text-muted)] mr-2.5 shrink-0"
            aria-hidden="true"
          />
          <input
            id="home-search-input"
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
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowFilterModal(true)}
          aria-label="Buka filter dan urutan katalog"
          className="min-h-[46px] min-w-[46px] px-4 rounded-full ptw-btn-surface inline-flex items-center justify-center gap-2 text-xs font-semibold shrink-0"
        >
          <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Filter</span>
        </button>
      </div>

      {/* Active Filter Chips */}
      {hasActiveFilters && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-[var(--color-text-muted)]">
            Filter aktif:
          </span>
          {activeCategory !== 'Semua' && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('Semua');
                setFilterCriteria((prev) => ({ ...prev, category: 'Semua' }));
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-[var(--color-bg-surface)] border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-accent)]"
            >
              <span>{activeCategory}</span>
              <X className="w-3.5 h-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
            </button>
          )}
          {activeRoast !== 'Semua' && (
            <button
              type="button"
              onClick={() => {
                setSelectedRoast('Semua');
                setFilterCriteria((prev) => ({ ...prev, roast: 'Semua' }));
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-[var(--color-bg-surface)] border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-accent)]"
            >
              <span>Sangrai: {activeRoast}</span>
              <X className="w-3.5 h-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
            </button>
          )}
          {filterCriteria.process !== 'Semua' && (
            <button
              type="button"
              onClick={() =>
                setFilterCriteria((prev) => ({ ...prev, process: 'Semua' }))
              }
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-[var(--color-bg-surface)] border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-accent)]"
            >
              <span>Proses: {filterCriteria.process}</span>
              <X className="w-3.5 h-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
            </button>
          )}
          {filterCriteria.maxPrice > 0 && (
            <button
              type="button"
              onClick={() =>
                setFilterCriteria((prev) => ({ ...prev, maxPrice: 0 }))
              }
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-[var(--color-bg-surface)] border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-accent)]"
            >
              <span>
                {filterCriteria.maxPrice === 250000
                  ? '≤ Rp 250rb/kg'
                  : filterCriteria.maxPrice === 350000
                    ? 'Rp 250rb–350rb/kg'
                    : '> Rp 350rb/kg'}
              </span>
              <X className="w-3.5 h-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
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

      {/* Editorial Hero + Right Info Stack */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 relative overflow-hidden rounded-[24px] ptw-surface-espresso text-white p-6 sm:p-8 min-h-[250px] flex flex-col justify-between">
          <img
            src="/assets/c291c.png"
            alt=""
            aria-hidden="true"
            width={640}
            height={400}
            fetchPriority="high"
            className="absolute right-0 top-0 bottom-0 h-full w-[62%] object-cover opacity-40 mix-blend-screen pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#1D110B] via-[#1D110B]/88 via-45% to-transparent pointer-events-none"
          />
          <div className="relative z-10 max-w-lg space-y-3">
            <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-tight text-white">
              Sangrai Segar Mingguan
            </h1>
            <p className="text-sm sm:text-[15px] text-[#EFE4DA] leading-relaxed">
              Espresso blend premium, komersial, dan robusta pilihan yang
              disangrai segar di Purwokerto Utara. Free sampling bisa datang
              langsung ke toko kami.
            </p>
          </div>
          <div className="relative z-10 mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className="min-h-[44px] px-5 rounded-full ptw-btn-crema text-sm font-semibold inline-flex items-center gap-2"
            >
              <span>Lihat Semua Katalog</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <a
              href="https://wa.me/6281327559999"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 rounded-full border border-[#F6D2AF]/40 bg-white/10 hover:bg-white/20 text-[#F6D2AF] text-xs font-semibold inline-flex items-center tabular-nums transition-colors"
            >
              WA: +62 813 2755 9999
            </a>
          </div>
        </div>

        <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          <div className="ptw-surface-card rounded-[24px] p-5 flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-[12px] bg-[#FDF3EB] text-[var(--color-text-accent)] shrink-0 border border-[#DFB995] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-base font-bold text-[var(--color-text-primary)] leading-snug">
                Jaminan Sangrai Segar
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed">
                Dikemas dengan katup satu arah tepat setelah fase resting agar
                aroma dan crema tetap optimal saat diseduh.
              </p>
            </div>
          </div>

          <div className="ptw-surface-card rounded-[24px] p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-[12px] bg-[var(--color-bg-anchor)] text-[var(--ptw-crema-300)] shrink-0 flex items-center justify-center">
                <BookOpen className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="font-serif text-base font-bold text-[var(--color-text-primary)] leading-snug">
                  Bingung Pilih Gilingan?
                </h2>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed">
                  Cocokkan ukuran gilingan untuk espresso, V60, French press,
                  hingga tubruk.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGrindGuide(true)}
              className="min-h-[44px] w-full rounded-full ptw-btn-surface text-xs font-semibold"
            >
              Buka Panduan Gilingan
            </button>
          </div>
        </div>
      </section>

      {/* Balanced 3-Column Category Row */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-xl font-bold text-[var(--color-text-primary)]">
              Lini Biji Kopi Patawi
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              Pilih kategori sesuai kebutuhan seduh rumahan atau kedai Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className="min-h-[44px] px-2 text-xs font-semibold text-[var(--color-text-accent)] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Lihat Semua
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {categories.map((cat) => {
            const Icon = cat.icon;
            const count = products.filter((p) =>
              matchesProductCategory(p, cat.id),
            ).length;
            const isSelected = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  const next = isSelected ? 'Semua' : cat.id;
                  setSelectedCategory(next);
                  setFilterCriteria((prev) => ({ ...prev, category: next }));
                }}
                className={`min-h-[68px] p-4 rounded-[16px] text-left flex items-center gap-3 transition-colors border ${
                  isSelected
                    ? 'bg-[var(--color-bg-anchor)] text-white border-[var(--color-bg-anchor)]'
                    : 'ptw-surface-card text-[var(--color-text-primary)] hover:border-[#C7B7A6]'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-[10px] shrink-0 flex items-center justify-center ${
                    isSelected
                      ? 'bg-white/12 text-[var(--ptw-crema-300)]'
                      : 'bg-[#FDF3EB] text-[var(--color-text-accent)] border border-[#E6C7A8]'
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">
                      {cat.label}
                    </span>
                    <span
                      className={`text-xs font-semibold tabular-nums shrink-0 ${
                        isSelected
                          ? 'text-[var(--ptw-gold-200)]'
                          : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-0.5 truncate ${
                      isSelected
                        ? 'text-[#EFE4DA]'
                        : 'text-[var(--color-text-muted)]'
                    }`}
                  >
                    {cat.note}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap pt-1">
          <span className="text-xs font-semibold text-[var(--color-text-muted)] mr-1">
            Profil sangrai:
          </span>
          {roastPills.map((roast) => {
            const isActive = activeRoast === roast;
            return (
              <button
                key={roast}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setSelectedRoast(roast);
                  setFilterCriteria((prev) => ({ ...prev, roast }));
                }}
                className={`min-h-[44px] px-4 rounded-full text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)]'
                    : 'ptw-btn-surface'
                }`}
              >
                {roast === 'Semua' ? 'Semua Sangrai' : roast}
              </button>
            );
          })}
        </div>
      </section>

      {/* Product Showcase Grid (Balanced 3x2 default on desktop) */}
      <section id="katalog" className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-serif text-xl font-bold text-[var(--color-text-primary)]">
            {hasActiveFilters ? 'Hasil Pencarian' : 'Pilihan dari Roastery'}
          </h2>
          <span className="text-xs font-semibold text-[var(--color-text-muted)] tabular-nums">
            {hasActiveFilters
              ? `${filteredProducts.length} produk cocok`
              : `Menampilkan ${displayedProducts.length} dari ${products.length} produk`}
          </span>
        </div>

        {catalogError && (
          <div
            role="alert"
            className="rounded-[16px] bg-[var(--color-danger-bg)] border border-[var(--color-danger)]/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-sm text-[var(--color-danger)]">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{catalogError}</span>
            </div>
            <button
              type="button"
              onClick={() => void refreshCatalog()}
              className="min-h-[44px] px-4 rounded-full bg-[var(--color-danger)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Coba Lagi</span>
            </button>
          </div>
        )}

        {catalogLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2, 3, 4, 5].map((slot) => (
              <div
                key={slot}
                className="ptw-surface-card rounded-[24px] p-3 space-y-3"
              >
                <div className="aspect-square w-full rounded-[12px] ptw-shimmer" />
                <div className="h-4 w-1/2 rounded-full ptw-shimmer" />
                <div className="h-5 w-3/4 rounded-full ptw-shimmer" />
                <div className="h-11 w-full rounded-full ptw-shimmer" />
              </div>
            ))}
          </div>
        ) : displayedProducts.length === 0 ? (
          <div className="ptw-surface-card rounded-[24px] p-8 text-center space-y-3">
            <Coffee
              className="w-9 h-9 text-[var(--color-text-accent)] mx-auto"
              aria-hidden="true"
            />
            <h3 className="font-serif text-lg font-bold text-[var(--color-text-primary)]">
              Tidak Ada Kopi yang Cocok
            </h3>
            <p className="text-sm text-[var(--color-text-secondary)] max-w-md mx-auto">
              Coba ubah kata kunci atau reset filter untuk melihat seluruh
              koleksi Patawi Coffee Roastery.
            </p>
            <button
              type="button"
              onClick={resetFilter}
              className="min-h-[44px] px-5 rounded-full ptw-btn-espresso text-xs font-semibold"
            >
              Reset Semua Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedProducts.map((p) => (
              <ProductGridCard
                key={p.id}
                product={p}
                isFavorite={favorites.includes(p.id)}
                isPopped={poppedFavId === p.id}
                isMemberActive={isMemberActive}
                onSelect={setSelectedProductModal}
                onToggleFavorite={handleToggleFavorite}
              />
            ))}
          </div>
        )}

        {showCatalogCta && (
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className="min-h-[46px] px-6 rounded-full ptw-btn-espresso text-sm font-semibold inline-flex items-center gap-2"
            >
              <span>Lihat Semua {products.length} Produk</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>

      {/* Honest In-Store Info Card */}
      <section className="ptw-surface-card rounded-[24px] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <h2 className="font-serif text-xl font-bold text-[var(--color-text-primary)]">
            Coba Langsung di Roastery Purwokerto
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
            Kunjungi kami untuk{' '}
            <em className="font-medium text-[var(--color-text-primary)]">
              free sampling bisa datang ke toko kami
            </em>{' '}
            di Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab. Banyumas
            53171, atau hubungi WhatsApp{' '}
            <a
              href="https://wa.me/6281327559999"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[var(--color-text-accent)] underline underline-offset-4 tabular-nums"
            >
              +62 813 2755 9999
            </a>
            .
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('catalog')}
          className="min-h-[44px] px-5 rounded-full ptw-btn-surface text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0"
        >
          <span>Jelajahi Katalog</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </section>
    </div>
  );
};
