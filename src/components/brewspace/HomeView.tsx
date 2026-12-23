'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  BookOpen,
  Coffee,
  CoffeeBean,
  Flame,
  MagnifyingGlass,
  SealCheck,
  SlidersHorizontal,
  Storefront,
  Trophy,
  WarningCircle,
  WhatsappLogo,
  X,
} from '@phosphor-icons/react';
import {
  STORE_ADDRESS,
  STORE_WHATSAPP_DISPLAY,
  STORE_WHATSAPP_URL,
} from '@/lib/config/brand';
import {
  getNormalizedPricePerKg,
  matchesProductCategory,
  useBrewSpace,
  type BrewRoastFilter,
} from '@/context/BrewSpaceProvider';
import { ProductGridCard } from './ProductGridCard';
import { ScrollReveal } from './ScrollReveal';

const MARQUEE_ITEMS = [
  'Sangrai Segar Purwokerto Utara',
  'Fresh Roast Mingguan',
  'Gratis Pilih Ukuran Gilingan',
  'Free Sampling di Toko',
  'Kemasan Katup Satu Arah',
  'Tarif Khusus Member B2B Kedai',
];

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
  const [heroParallax, setHeroParallax] = useState(0);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        const y = Math.min(480, Math.max(0, window.scrollY));
        setHeroParallax(Math.round(y * 0.14 * 10) / 10);
        rafId = 0;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const handleToggleFavorite = (productId: string) => {
    setPoppedFavId(productId);
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    popTimerRef.current = setTimeout(() => setPoppedFavId(null), 360);
    void toggleFavorite(productId);
  };

  const categories = [
    {
      id: 'Premium Espresso Blend',
      label: 'Premium Espresso Blend',
      note: 'Fijne Dag · 200g, 500g, 1kg',
      icon: Trophy,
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

  const roastTrayRef = useRef<HTMLDivElement>(null);
  const roastBtnRefs = useRef<Partial<Record<BrewRoastFilter, HTMLButtonElement | null>>>(
    {},
  );
  const [roastPill, setRoastPill] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });
  const [roastHover, setRoastHover] = useState<{
    left: number;
    width: number;
    visible: boolean;
  }>({ left: 0, width: 0, visible: false });

  const measureRoastPill = useCallback(() => {
    const key: BrewRoastFilter =
      activeRoast === 'Medium' || activeRoast === 'Medium-Dark'
        ? activeRoast
        : 'Semua';
    const el = roastBtnRefs.current[key];
    if (!el) return;
    setRoastPill({ left: el.offsetLeft, width: el.offsetWidth });
  }, [activeRoast]);

  useEffect(() => {
    measureRoastPill();
    const trayEl = roastTrayRef.current;
    if (!trayEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureRoastPill());
    ro.observe(trayEl);
    return () => ro.disconnect();
  }, [measureRoastPill]);

  const handleRoastHover = (roast: BrewRoastFilter) => {
    const currentKey: BrewRoastFilter =
      activeRoast === 'Medium' || activeRoast === 'Medium-Dark'
        ? activeRoast
        : 'Semua';
    if (roast === currentKey) {
      setRoastHover((prev) => ({ ...prev, visible: false }));
      return;
    }
    const el = roastBtnRefs.current[roast];
    if (!el) return;
    setRoastHover({ left: el.offsetLeft, width: el.offsetWidth, visible: true });
  };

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
    <div className="font-sans">
      {/* Band 1: Warm Stone-Parchment Opening with Full-Impact Espresso Hero Stage */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-6 space-y-4">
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
          <div className="rounded-[16px] ptw-surface-espresso text-[var(--color-text-on-anchor)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--ptw-gold-200)]">
              Harga Member B2B Aktif
            </span>
            <span className="text-[#EFE4DA]">
              Seluruh harga katalog otomatis menampilkan tarif member Anda.
            </span>
          </div>
        )}

        <section className="relative overflow-hidden rounded-[28px] ptw-surface-espresso text-white px-6 py-8 sm:px-10 sm:py-11 min-h-[300px] sm:min-h-[340px] flex flex-col justify-between">
          <div
            aria-hidden="true"
            className="absolute right-0 top-0 bottom-0 h-full w-full sm:w-[66%] pointer-events-none select-none"
            style={{ transform: `translate3d(0, ${heroParallax}px, 0)` }}
          >
            <img
              src="/assets/c291c.png"
              alt=""
              aria-hidden="true"
              width={720}
              height={480}
              fetchPriority="high"
              className="w-full h-full object-cover opacity-70 ptw-hero-photo-settle"
            />
          </div>
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#160C07] via-[#1B0F09]/88 via-50% to-[#160C07]/25 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#160C07]/75 via-transparent to-[#160C07]/20 pointer-events-none sm:hidden"
          />

          <div className="relative z-10 max-w-xl space-y-3.5">
            <p
              className="ptw-hero-rise text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ptw-crema-300)]"
              style={{ '--ptw-delay': '60ms' } as React.CSSProperties}
            >
              Patawi Coffee Roastery · Purwokerto Utara
            </p>
            <h1 className="font-serif text-3xl sm:text-5xl font-bold leading-[1.1] tracking-[-0.015em] text-white flex flex-wrap gap-x-2.5 sm:gap-x-3">
              {['Sangrai', 'Segar', 'Mingguan'].map((word, idx) => (
                <span key={word} className="overflow-hidden inline-block pb-1">
                  <span
                    className="ptw-hero-word inline-block"
                    style={
                      { '--ptw-delay': `${140 + idx * 85}ms` } as React.CSSProperties
                    }
                  >
                    {word}
                  </span>
                </span>
              ))}
            </h1>
            <p
              className="ptw-hero-rise text-sm sm:text-[15px] text-[#EDE2D6] leading-relaxed max-w-lg"
              style={{ '--ptw-delay': '380ms' } as React.CSSProperties}
            >
              Espresso blend premium, komersial, dan robusta pilihan yang
              disangrai segar untuk seduh rumahan maupun kedai. Free sampling
              bisa datang langsung ke toko kami.
            </p>
          </div>

          <div
            className="ptw-hero-rise relative z-10 mt-7 flex flex-wrap items-center gap-3"
            style={{ '--ptw-delay': '480ms' } as React.CSSProperties}
          >
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className="group min-h-[46px] px-6 rounded-full ptw-btn-terracotta text-sm font-semibold inline-flex items-center gap-2"
            >
              <span>Lihat Semua Katalog</span>
              <ArrowRight
                size={16}
                weight="bold"
                aria-hidden="true"
                className="transition-transform duration-150 ease-out group-hover:translate-x-1"
              />
            </button>
            <a
              href={STORE_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[46px] px-5 rounded-full border border-[var(--ptw-gold-200)]/40 bg-[#160C07]/55 hover:bg-[#160C07]/80 text-[var(--ptw-gold-200)] text-xs font-semibold inline-flex items-center gap-2 tabular-nums transition-colors"
            >
              <WhatsappLogo size={16} weight="duotone" aria-hidden="true" />
              <span>{STORE_WHATSAPP_DISPLAY}</span>
            </a>
          </div>
        </section>
      </div>

      {/* Band 2: Full-Bleed Seamless GPU-Composited Marquee Ribbon */}
      <div
        aria-label="Keunggulan Patawi Coffee Roastery"
        className="w-full bg-[var(--ptw-espresso-950)] border-y border-[var(--ptw-crema-300)]/20 py-3 ptw-marquee-wrap shadow-[inset_0_1px_0_rgba(253,184,130,0.08),0_6px_18px_-12px_rgba(22,12,7,0.45)]"
      >
        {[0, 1].map((dup) => (
          <div
            key={dup}
            aria-hidden={dup === 1 || undefined}
            className="ptw-marquee-group text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ptw-gold-200)] gap-7 pr-7"
          >
            {MARQUEE_ITEMS.map((item) => (
              <span key={`${dup}-${item}`} className="inline-flex items-center gap-7 shrink-0">
                <span>{item}</span>
                <CoffeeBean
                  size={13}
                  weight="fill"
                  aria-hidden="true"
                  className="text-[var(--ptw-terracotta-600)] shrink-0"
                />
              </span>
            ))}
          </div>
        ))}
      </div>

      {/* Band 3: Borderless Editorial Trust Strip (Breaks Card Soup!) */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-7">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-0 md:divide-x md:divide-[var(--color-border-strong)]">
          <ScrollReveal delayMs={0} className="flex items-start gap-3.5 md:pr-6">
            <SealCheck
              size={26}
              weight="duotone"
              aria-hidden="true"
              className="text-[var(--color-text-accent)] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <h2 className="font-serif text-base font-bold text-[var(--color-text-primary)] leading-snug">
                Jaminan Sangrai Segar
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed">
                Dikemas dengan katup satu arah tepat setelah fase resting agar
                aroma dan crema tetap optimal.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delayMs={100} className="flex items-start gap-3.5 md:px-6">
            <BookOpen
              size={26}
              weight="duotone"
              aria-hidden="true"
              className="text-[var(--color-text-accent)] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <h2 className="font-serif text-base font-bold text-[var(--color-text-primary)] leading-snug">
                Bingung Pilih Gilingan?
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed">
                Cocokkan ukuran gilingan untuk espresso, V60, hingga tubruk.{' '}
                <button
                  type="button"
                  onClick={() => setShowGrindGuide(true)}
                  className="font-semibold text-[var(--color-text-accent)] underline underline-offset-4 hover:text-[var(--color-accent-hover)]"
                >
                  Buka Panduan
                </button>
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delayMs={200} className="flex items-start gap-3.5 md:pl-6">
            <Storefront
              size={26}
              weight="duotone"
              aria-hidden="true"
              className="text-[var(--color-text-accent)] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <h2 className="font-serif text-base font-bold text-[var(--color-text-primary)] leading-snug">
                Free Sampling di Toko
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed">
                Coba seduh langsung di Pabuaran, Purwokerto Utara sebelum pesan
                untuk rumah atau kedai Anda.
              </p>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Band 4: Soft Cream Tonal Surface — Categories, Search, & Product Grid */}
      <div className="w-full bg-[var(--color-bg-soft)] border-t border-[var(--color-border-strong)]/80 py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          {/* Balanced 3-Column Category Row */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--color-text-accent)]">
                  Koleksi Biji
                </p>
                <h2 className="font-serif text-2xl sm:text-[28px] font-bold text-[var(--color-text-primary)] tracking-[-0.01em] mt-0.5">
                  Lini Biji Kopi Patawi
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className="min-h-[44px] px-2 text-xs font-semibold text-[var(--color-text-accent)] hover:text-[var(--color-accent-hover)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Lihat Semua</span>
                <ArrowRight size={13} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
              {categories.map((cat, idx) => {
                const Icon = cat.icon;
                const count = products.filter((p) =>
                  matchesProductCategory(p, cat.id),
                ).length;
                const isSelected = activeCategory === cat.id;
                return (
                  <ScrollReveal key={cat.id} delayMs={idx * 90}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        const next = isSelected ? 'Semua' : cat.id;
                        setSelectedCategory(next);
                        setFilterCriteria((prev) => ({ ...prev, category: next }));
                      }}
                      className={`group w-full min-h-[76px] p-4 rounded-[18px] text-left flex items-center gap-3.5 transition-[transform,box-shadow,border-color,background-color] duration-200 active:scale-[0.98] ${
                        isSelected
                          ? 'ptw-surface-espresso text-white'
                          : 'ptw-surface-card ptw-surface-card-interactive text-[var(--color-text-primary)]'
                      }`}
                    >
                      <div
                        className={`w-11 h-11 rounded-[12px] shrink-0 flex items-center justify-center transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3 ${
                          isSelected
                            ? 'ptw-icon-well-dark text-[var(--ptw-crema-300)]'
                            : 'ptw-icon-well text-[var(--color-text-accent)]'
                        }`}
                      >
                        <Icon
                          size={22}
                          weight="duotone"
                          aria-hidden="true"
                          className="drop-shadow-[0_1px_1px_rgba(32,19,12,0.2)]"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold truncate">
                            {cat.label}
                          </span>
                          <span
                            className={`text-xs font-bold tabular-nums shrink-0 px-2.5 py-0.5 rounded-full ${
                              isSelected
                                ? 'ptw-pill-count-dark text-[var(--ptw-gold-200)]'
                                : 'ptw-pill-count text-[var(--color-text-secondary)]'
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
                  </ScrollReveal>
                );
              })}
            </div>
          </section>

          {/* Integrated Search, Filter & Recessed Roast Tray */}
          <section className="space-y-3">
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              <div className="flex-1 min-h-[48px] flex items-center ptw-surface-card rounded-full px-4 focus-within:ring-2 focus-within:ring-[var(--color-accent)] transition-shadow">
                <label htmlFor="home-search-input" className="sr-only">
                  Cari biji kopi, lini blend, atau catatan rasa
                </label>
                <MagnifyingGlass
                  size={18}
                  weight="regular"
                  className="text-[var(--color-text-muted)] mr-2.5 shrink-0"
                  aria-hidden="true"
                />
                <input
                  id="home-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari biji kopi, asal daerah, atau rasa..."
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

              <div className="flex items-center gap-2.5 shrink-0">
                <div
                  ref={roastTrayRef}
                  role="group"
                  aria-label="Filter profil sangrai"
                  onMouseLeave={() =>
                    setRoastHover((prev) => ({ ...prev, visible: false }))
                  }
                  className="relative inline-flex items-center p-1 rounded-full ptw-surface-recessed overflow-hidden"
                >
                  <span
                    aria-hidden="true"
                    className="ptw-hover-pill absolute top-1 bottom-1 left-0 rounded-full bg-white/75 pointer-events-none"
                    style={{
                      width: roastHover.width,
                      transform: `translateX(${roastHover.left}px)`,
                      opacity: roastHover.visible && roastHover.width > 0 ? 1 : 0,
                    }}
                  />

                  {roastPill.width > 0 && (
                    <span
                      aria-hidden="true"
                      className="ptw-sliding-pill bg-[var(--ptw-espresso-900)] rounded-full absolute top-1 bottom-1 left-0 pointer-events-none"
                      style={{
                        width: roastPill.width,
                        transform: `translateX(${roastPill.left}px)`,
                      }}
                    />
                  )}

                  {roastPills.map((roast) => {
                    const isActive =
                      roast === 'Semua'
                        ? activeRoast !== 'Medium' && activeRoast !== 'Medium-Dark'
                        : activeRoast === roast;
                    const useStaticBg = isActive && roastPill.width === 0;
                    return (
                      <button
                        key={roast}
                        ref={(el) => {
                          roastBtnRefs.current[roast] = el;
                        }}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => {
                          setSelectedRoast(roast);
                          setFilterCriteria((prev) => ({ ...prev, roast }));
                        }}
                        onMouseEnter={() => handleRoastHover(roast)}
                        className={`relative z-10 min-h-[38px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-500 ${
                          isActive
                            ? `text-[var(--ptw-gold-200)] ${useStaticBg ? 'bg-[var(--ptw-espresso-900)]' : ''}`
                            : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {roast === 'Semua' ? 'Semua' : roast}
                      </button>
                    );
                  })}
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
            </div>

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
                    <X size={13} weight="bold" className="text-[var(--color-text-muted)]" aria-hidden="true" />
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
                    <X size={13} weight="bold" className="text-[var(--color-text-muted)]" aria-hidden="true" />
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
                    <X size={13} weight="bold" className="text-[var(--color-text-muted)]" aria-hidden="true" />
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
          </section>

          {/* Product Showcase Grid */}
          <section id="katalog" className="space-y-5">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-serif text-2xl sm:text-[28px] font-bold text-[var(--color-text-primary)] tracking-[-0.01em]">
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
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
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
            ) : displayedProducts.length === 0 ? (
              <div className="ptw-surface-card rounded-[24px] p-10 text-center space-y-3">
                <Coffee
                  size={36}
                  weight="duotone"
                  className="text-[var(--color-text-accent)] mx-auto"
                  aria-hidden="true"
                />
                <h3 className="font-serif text-xl font-bold text-[var(--color-text-primary)]">
                  Tidak Ada Kopi yang Cocok
                </h3>
                <p className="text-sm text-[var(--color-text-secondary)] max-w-md mx-auto">
                  Coba ubah kata kunci atau reset filter untuk melihat seluruh
                  koleksi Patawi Coffee Roastery.
                </p>
                <button
                  type="button"
                  onClick={resetFilter}
                  className="min-h-[44px] px-5 rounded-full ptw-btn-terracotta text-xs font-semibold"
                >
                  Reset Semua Filter
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
                {displayedProducts.map((p, idx) => (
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

            {showCatalogCta && (
              <div className="pt-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => setActiveTab('catalog')}
                  className="min-h-[48px] px-7 rounded-full ptw-btn-terracotta text-sm font-semibold inline-flex items-center gap-2"
                >
                  <span>Lihat Semua {products.length} Produk</span>
                  <ArrowRight size={16} weight="bold" aria-hidden="true" />
                </button>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Band 5: Full-Bleed Rich Espresso Climax Band (Grounds into Footer) */}
      <section className="w-full bg-gradient-to-br from-[#2B1810] via-[#1E100A] to-[#140B07] text-white border-t border-[var(--ptw-crema-300)]/18">
        <ScrollReveal className="max-w-6xl mx-auto px-4 sm:px-6 py-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ptw-crema-300)]">
              Kunjungi Roastery
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-white tracking-[-0.01em]">
              Coba Langsung di Roastery Purwokerto
            </h2>
            <p className="text-sm text-[#E8DBCC] leading-relaxed">
              Nikmati{' '}
              <em className="font-semibold text-[var(--ptw-gold-200)]">
                free sampling bisa datang ke toko kami
              </em>{' '}
              di {STORE_ADDRESS}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className="group min-h-[46px] px-6 rounded-full ptw-btn-crema text-sm font-semibold inline-flex items-center gap-2"
            >
              <span>Jelajahi Katalog</span>
              <ArrowRight
                size={16}
                weight="bold"
                aria-hidden="true"
                className="transition-transform duration-150 ease-out group-hover:translate-x-1"
              />
            </button>
            <a
              href={STORE_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[46px] px-5 rounded-full border border-[var(--ptw-gold-200)]/40 bg-white/8 hover:bg-white/15 text-[var(--ptw-gold-200)] text-xs font-semibold inline-flex items-center gap-2 tabular-nums transition-colors"
            >
              <WhatsappLogo size={16} weight="duotone" aria-hidden="true" />
              <span>Chat WhatsApp</span>
            </a>
          </div>
        </ScrollReveal>
      </section>
    </div>
  );
};
