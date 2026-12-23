'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Flame, SignIn } from '@phosphor-icons/react';
import {
  useBrewSpace,
  type BrewActiveTab,
} from '@/context/BrewSpaceProvider';

interface PillBounds {
  left: number;
  width: number;
}

export const BrewSpaceHeader: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    orders,
    cartCount,
    currentUser,
    isLoggedIn,
    setShowAuthModal,
  } = useBrewSpace();

  const activeOrdersCount = orders.filter(
    (o) => !['Selesai', 'Dibatalkan', 'Kedaluwarsa'].includes(o.dbStatus),
  ).length;
  const isAdminRole =
    currentUser?.role === 'admin' || currentUser?.role === 'owner';

  const desktopTabs: { id: BrewActiveTab; label: string; badge?: number }[] = [
    { id: 'home', label: 'Beranda' },
    { id: 'catalog', label: 'Katalog' },
    { id: 'cart', label: 'Keranjang', badge: cartCount },
    { id: 'tracking', label: 'Pesanan', badge: activeOrdersCount },
    { id: 'profile', label: 'Profil' },
  ];

  const navRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Partial<Record<BrewActiveTab, HTMLButtonElement | null>>>(
    {},
  );
  const [activePill, setActivePill] = useState<PillBounds>({ left: 0, width: 0 });
  const [hoverPill, setHoverPill] = useState<PillBounds & { visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  });
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const updateProgress = () => {
      const scrollTop = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
      setScrollProgress(ratio);
      rafId = 0;
    };
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateProgress);
    };
    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [activeTab]);

  const measureActivePill = useCallback(() => {
    const el = tabRefs.current[activeTab];
    if (!el) return;
    setActivePill({ left: el.offsetLeft, width: el.offsetWidth });
  }, [activeTab]);

  useEffect(() => {
    measureActivePill();
    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureActivePill());
    ro.observe(navEl);
    return () => ro.disconnect();
  }, [measureActivePill, cartCount, activeOrdersCount]);

  const handleTabHover = (id: BrewActiveTab) => {
    if (id === activeTab) {
      setHoverPill((prev) => ({ ...prev, visible: false }));
      return;
    }
    const el = tabRefs.current[id];
    if (!el) return;
    setHoverPill({ left: el.offsetLeft, width: el.offsetWidth, visible: true });
  };

  return (
    <header className="sticky top-0 z-30 bg-[var(--color-bg-canvas)]/95 backdrop-blur-md border-b border-[rgba(38,22,15,0.18)] px-4 sm:px-6 py-2.5 shrink-0 shadow-[0_1px_0_rgba(255,255,255,0.65),0_8px_20px_-14px_rgba(22,12,7,0.34)]">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="flex items-center text-left min-h-[44px] group active:scale-[0.98] transition-transform"
          aria-label="Kembali ke Beranda Patawi BrewSpace"
        >
          <img
            src="/assets/patawi-logo-dark.png"
            alt=""
            aria-hidden="true"
            width={34}
            height={34}
            className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0 mr-2.5 transition-transform duration-200 group-hover:scale-105"
          />
          <div className="flex flex-col">
            <span className="font-serif text-[22px] font-bold text-[var(--color-text-primary)] tracking-tight leading-none group-hover:text-[var(--color-text-accent)] transition-colors">
              Patawi
            </span>
            <span className="font-serif text-[14px] font-medium text-[var(--color-text-accent)] tracking-tight leading-none mt-0.5">
              BrewSpace
            </span>
          </div>
        </button>

        <nav
          ref={navRef}
          aria-label="Navigasi Utama"
          onMouseLeave={() =>
            setHoverPill((prev) => ({ ...prev, visible: false }))
          }
          className="hidden md:flex items-center gap-0.5 ptw-nav-tray p-1 rounded-full relative overflow-hidden"
        >
          <span
            aria-hidden="true"
            className="ptw-hover-pill absolute top-1 bottom-1 left-0 rounded-full bg-white/80 pointer-events-none"
            style={{
              width: hoverPill.width,
              transform: `translateX(${hoverPill.left}px)`,
              opacity: hoverPill.visible && hoverPill.width > 0 ? 1 : 0,
            }}
          />

          {activePill.width > 0 && (
            <span
              aria-hidden="true"
              className="ptw-sliding-pill bg-[var(--color-bg-anchor)] rounded-full absolute top-1 bottom-1 left-0 pointer-events-none"
              style={{
                width: activePill.width,
                transform: `translateX(${activePill.left}px)`,
              }}
            />
          )}

          {desktopTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const useStaticBg = isActive && activePill.width === 0;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                onMouseEnter={() => handleTabHover(tab.id)}
                className={`relative z-10 px-4 py-2 rounded-full text-xs transition-colors duration-500 flex items-center gap-1.5 min-h-[40px] ${
                  isActive
                    ? `text-[var(--ptw-gold-200)] font-semibold ${useStaticBg ? 'bg-[var(--color-bg-anchor)]' : ''}`
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] font-medium'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    key={`${tab.id}-${tab.badge}`}
                    className="bg-[var(--color-accent)] text-white tabular-nums text-xs font-bold px-1.5 rounded-full leading-5 ptw-badge-bump"
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {isAdminRole && (
            <Link
              href="/admin"
              className="hidden sm:inline-flex items-center gap-1.5 ptw-btn-surface px-3.5 py-2 rounded-full text-xs font-semibold min-h-[44px]"
            >
              <Flame
                size={15}
                weight="fill"
                className="text-[var(--color-text-accent)]"
                aria-hidden="true"
              />
              <span>Admin</span>
            </Link>
          )}

          {isLoggedIn && currentUser ? (
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="flex items-center justify-center gap-2 p-1.5 sm:pl-3.5 sm:pr-1.5 rounded-full ptw-btn-surface min-h-[44px] min-w-[44px]"
              aria-label="Buka Profil Akun"
            >
              <span className="text-xs font-semibold text-[var(--color-text-primary)] max-w-[96px] truncate hidden sm:inline">
                {(currentUser.fullName || currentUser.email).split(' ')[0]}
              </span>
              <div className="w-8 h-8 sm:w-7 sm:h-7 rounded-full overflow-hidden border border-[var(--color-accent)]/60 shrink-0 bg-[var(--color-bg-canvas)]">
                <img
                  src={currentUser.avatarUrl || '/assets/9e21e.png'}
                  alt={currentUser.fullName || 'Pelanggan'}
                  width={28}
                  height={28}
                  onError={(e) => {
                    e.currentTarget.src = '/assets/9e21e.png';
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="flex items-center gap-1.5 ptw-btn-espresso px-4 py-2 rounded-full text-xs font-semibold min-h-[44px]"
            >
              <SignIn
                size={15}
                weight="bold"
                className="text-[var(--ptw-crema-300)]"
                aria-hidden="true"
              />
              <span>Masuk</span>
            </button>
          )}
        </div>
      </div>
      <div
        aria-hidden="true"
        className="ptw-scroll-progress absolute bottom-0 left-0 right-0 h-[2px] pointer-events-none"
        style={{ transform: `scaleX(${scrollProgress})` }}
      />
    </header>
  );
};
