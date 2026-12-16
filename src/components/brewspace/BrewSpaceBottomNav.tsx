'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Coffee,
  Store,
  ShoppingBag,
  ReceiptText,
  User,
} from 'lucide-react';
import {
  useBrewSpace,
  type BrewActiveTab,
} from '@/context/BrewSpaceProvider';

export const BrewSpaceBottomNav: React.FC = () => {
  const { activeTab, setActiveTab, cartCount, orders } = useBrewSpace();

  const activeOrdersCount = orders.filter((o) => o.status !== 'delivered').length;

  const customerTabs: {
    id: BrewActiveTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'home', label: 'Beranda', icon: Coffee },
    { id: 'catalog', label: 'Katalog', icon: Store },
    { id: 'cart', label: 'Keranjang', icon: ShoppingBag, badge: cartCount },
    {
      id: 'tracking',
      label: 'Pesanan',
      icon: ReceiptText,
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
      className="fixed bottom-0 left-0 right-0 md:hidden z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom,12px))] pointer-events-none select-none"
    >
      <div
        ref={dockRef}
        className="pointer-events-auto relative max-w-md mx-auto rounded-full ptw-surface-espresso px-2 py-1.5 backdrop-blur-xl flex items-center justify-around"
      >
        {/* Gliding Crema Indicator Pill */}
        {pill.width > 0 && (
          <span
            aria-hidden="true"
            className="ptw-sliding-pill bg-[#FDB882] rounded-full absolute top-1.5 bottom-1.5 left-0 shadow-[0_4px_12px_rgba(253,184,130,0.35)] pointer-events-none"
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
              onClick={() => setActiveTab(tab.id)}
              className={`relative z-10 flex flex-col items-center justify-center px-3 py-1.5 rounded-full transition-colors duration-200 cursor-pointer min-w-[58px] min-h-[44px] active:scale-[0.96] ${
                isActive
                  ? `text-[#26160F] ${useStaticBg ? 'bg-[#FDB882] shadow-sm' : ''}`
                  : 'text-[#E5D7CE]/80 hover:text-white group'
              }`}
              aria-label={tab.label}
            >
              <div className="relative">
                <Icon
                  className={`w-4 h-4 transition-colors ${
                    isActive
                      ? 'text-[#26160F]'
                      : 'text-[#E5D7CE]/80 group-hover:text-white'
                  }`}
                />
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    key={`dock-${tab.id}-${tab.badge}`}
                    className={`absolute -top-1.5 -right-2.5 font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.2 rounded-full leading-none shadow-xs ptw-badge-bump ${
                      isActive
                        ? 'bg-[#26160F] text-[#FDB882] border border-[#FDB882]/40'
                        : 'bg-[#C86826] text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </div>
              <span
                className={`text-[10.5px] tracking-tight mt-0.5 whitespace-nowrap ${
                  isActive
                    ? 'font-bold text-[#26160F]'
                    : 'font-medium text-[#E5D7CE]/80 group-hover:text-white'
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
