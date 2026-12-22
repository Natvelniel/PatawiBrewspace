'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Coffee,
  type Icon as PhosphorIcon,
  Receipt,
  ShoppingBag,
  Storefront,
  User,
} from '@phosphor-icons/react';
import {
  useBrewSpace,
  type BrewActiveTab,
} from '@/context/BrewSpaceProvider';

export const BrewSpaceBottomNav: React.FC = () => {
  const { activeTab, setActiveTab, cartCount, orders } = useBrewSpace();

  const activeOrdersCount = orders.filter(
    (o) => !['Selesai', 'Dibatalkan', 'Kedaluwarsa'].includes(o.dbStatus),
  ).length;

  const customerTabs: {
    id: BrewActiveTab;
    label: string;
    icon: PhosphorIcon;
    badge?: number;
  }[] = [
    { id: 'home', label: 'Beranda', icon: Coffee },
    { id: 'catalog', label: 'Katalog', icon: Storefront },
    { id: 'cart', label: 'Keranjang', icon: ShoppingBag, badge: cartCount },
    {
      id: 'tracking',
      label: 'Pesanan',
      icon: Receipt,
      badge: activeOrdersCount,
    },
    { id: 'profile', label: 'Profil', icon: User },
  ];

  const dockRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<BrewActiveTab, HTMLButtonElement | null>>>(
    {},
  );
  const [pill, setPill] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const measureDockPill = useCallback(() => {
    const el = tabRefs.current[activeTab];
    if (!el) return;
    setPill({ left: el.offsetLeft, width: el.offsetWidth });
  }, [activeTab]);

  useEffect(() => {
    measureDockPill();
    const dockEl = dockRef.current;
    if (!dockEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureDockPill());
    ro.observe(dockEl);
    return () => ro.disconnect();
  }, [measureDockPill, cartCount, activeOrdersCount]);

  return (
    <nav
      aria-label="Navigasi Bawah Mobile"
      className="fixed bottom-0 left-0 right-0 md:hidden z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom,12px))] pointer-events-none"
    >
      <div
        ref={dockRef}
        className="pointer-events-auto relative max-w-md mx-auto rounded-full ptw-surface-espresso p-1.5 flex items-center justify-around overflow-hidden"
      >
        {pill.width > 0 && (
          <span
            aria-hidden="true"
            className="ptw-sliding-pill bg-[var(--ptw-crema-300)] rounded-full absolute top-1.5 bottom-1.5 left-0 pointer-events-none"
            style={{
              width: pill.width,
              transform: `translateX(${pill.left}px)`,
            }}
          />
        )}

        {customerTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const useStaticBg = isActive && pill.width === 0;
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id)}
              className={`relative z-10 flex flex-col items-center justify-center px-2.5 py-1.5 rounded-full transition-colors duration-500 min-w-[58px] min-h-[48px] active:scale-[0.96] ${
                isActive
                  ? `text-[var(--ptw-espresso-900)] ${useStaticBg ? 'bg-[var(--ptw-crema-300)]' : ''}`
                  : 'text-[#EFE4DA] hover:text-white'
              }`}
              aria-label={tab.label}
            >
              <div className="relative">
                <Icon
                  size={18}
                  weight={isActive ? 'fill' : 'regular'}
                  aria-hidden={true}
                />
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    key={`dock-${tab.id}-${tab.badge}`}
                    className={`absolute -top-2 -right-3 tabular-nums text-xs font-bold px-1.5 rounded-full leading-4 ptw-badge-bump ${
                      isActive
                        ? 'bg-[var(--ptw-espresso-900)] text-[var(--ptw-crema-300)]'
                        : 'bg-[var(--color-accent)] text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </div>
              <span
                className={`text-xs tracking-tight mt-0.5 whitespace-nowrap ${
                  isActive ? 'font-bold' : 'font-medium'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
