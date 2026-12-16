'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, Bike, Flame, LogIn } from 'lucide-react';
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
    showToast,
    currentUser,
    isLoggedIn,
    setShowAuthModal,
  } = useBrewSpace();

  const activeOrdersCount = orders.filter((o) => o.status !== 'delivered').length;
  const isAdminRole =
    currentUser?.role === 'admin' || currentUser?.role === 'owner';
  const isDeliveryRole =
    currentUser?.role === 'delivery' || isAdminRole;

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
    <header className="sticky top-0 z-30 bg-[#F7F1E8]/94 backdrop-blur-xl border-b border-[#DDD0C0] px-4 sm:px-6 py-3 transition-colors select-none shrink-0">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
        {/* Clean Serif Brand Wordmark (zero blinking badge) */}
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="flex items-center text-left cursor-pointer group active:scale-[0.98] transition-transform"
        >
          <div className="flex flex-col">
            <span className="font-serif text-[22px] font-bold text-[#21150F] tracking-tight leading-none group-hover:text-[#865225] transition-colors">
              Patawi
            </span>
            <span className="font-serif text-[15px] font-medium text-[#865225] tracking-tight leading-none mt-0.5">
              BrewSpace
            </span>
          </div>
        </button>

        {/* Desktop Primary Tabs with Gliding Pill & Hover Ghost Pill */}
        <nav
          ref={navRef}
          aria-label="Navigasi Utama"
          onMouseLeave={() =>
            setHoverPill((prev) => ({ ...prev, visible: false }))
          }
          className="hidden md:flex items-center gap-1 ptw-nav-tray p-1 rounded-full relative"
        >
          {/* Hover Ghost Pill */}
          <span
            aria-hidden="true"
            className="ptw-hover-pill absolute top-1 bottom-1 left-0 rounded-full bg-white/85 border border-[#E3DAD0] pointer-events-none"
            style={{
              width: hoverPill.width,
              transform: `translateX(${hoverPill.left}px)`,
              opacity: hoverPill.visible && hoverPill.width > 0 ? 1 : 0,
            }}
          />

          {/* Gliding Active Espresso Pill */}
          {activePill.width > 0 && (
            <span
              aria-hidden="true"
              className="ptw-sliding-pill bg-[#21150F] rounded-full shadow-[0_2px_8px_rgba(33,21,15,0.22)] absolute top-1 bottom-1 left-0 pointer-events-none"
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
                onClick={() => setActiveTab(tab.id)}
                onMouseEnter={() => handleTabHover(tab.id)}
                className={`relative z-10 px-4 py-2 rounded-full text-xs transition-colors duration-200 cursor-pointer flex items-center gap-1.5 min-h-[38px] active:scale-[0.97] ${
                  isActive
                    ? `text-[#F6D2AF] font-semibold ${useStaticBg ? 'bg-[#21150F]' : ''}`
                    : 'text-[#52443D] hover:text-[#21150F] font-medium'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    key={`${tab.id}-${tab.badge}`}
                    className="bg-[#C86826] text-white font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.2 rounded-full leading-tight ptw-badge-bump"
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Actions: Refined Studio Role Pills, Notifications, Account */}
        <div className="flex items-center gap-2">
          {isAdminRole && (
            <Link
              href="/admin"
              className="hidden sm:inline-flex items-center gap-1.5 ptw-btn-surface text-[#21150F] px-3.5 py-1.5 rounded-full text-xs font-semibold min-h-[36px]"
            >
              <Flame className="w-3.5 h-3.5 text-[#C86826]" />
              <span>Admin Roastery</span>
            </Link>
          )}
          {isDeliveryRole && (
            <Link
              href="/delivery"
              className="hidden sm:inline-flex items-center gap-1.5 ptw-btn-surface text-[#21150F] px-3.5 py-1.5 rounded-full text-xs font-semibold min-h-[36px]"
            >
              <Bike className="w-3.5 h-3.5 text-[#6B4E3D]" />
              <span>Kurir DO</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => {
              setActiveTab('tracking');
              showToast(`Anda memiliki ${activeOrdersCount} pesanan aktif`);
            }}
            className="relative w-9 h-9 rounded-full ptw-btn-surface flex items-center justify-center cursor-pointer"
            title="Notifikasi Pesanan"
            aria-label="Notifikasi Pesanan"
          >
            <Bell className="w-4 h-4" />
            {activeOrdersCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 bg-[#C86826] rounded-full ring-2 ring-white" />
            )}
          </button>

          {isLoggedIn && currentUser ? (
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="flex items-center gap-2 p-1 pl-3 pr-1 rounded-full ptw-btn-surface min-h-[38px] cursor-pointer"
              title="Kelola Akun"
            >
              <span className="text-xs font-semibold text-[#21150F] max-w-[90px] truncate hidden sm:inline">
                {(currentUser.fullName || currentUser.email).split(' ')[0]}
              </span>
              <div className="w-7 h-7 rounded-full overflow-hidden border border-[#C86826]/60 shrink-0 bg-[#F7F1E8]">
                <img
                  src={currentUser.avatarUrl || '/assets/9e21e.png'}
                  alt={currentUser.fullName || 'Pelanggan'}
                  className="w-full h-full object-cover"
                />
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="flex items-center gap-1.5 ptw-btn-espresso px-4 py-2 rounded-full text-xs font-semibold cursor-pointer min-h-[38px]"
            >
              <LogIn className="w-3.5 h-3.5" /> Masuk
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
