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
        className="pointer-events-auto relative max-w-md mx-auto rounded-full bg-white/95 border border-[#E5DFD5] shadow-[0_10px_30px_-6px_rgba(30,25,22,0.14)] px-1.5 py-1.5 backdrop-blur-lg flex items-center justify-around"
      >
        {/* Gliding Espresso Charcoal Active Pill */}
        {pill.width > 0 && (
          <span
            aria-hidden="true"
            className="ptw-sliding-pill bg-[#1E1916] rounded-full absolute top-1.5 bottom-1.5 left-0 shadow-xs pointer-events-none"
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
                  ? `text-[#FCFBF8] ${useStaticBg ? 'bg-[#1E1916]' : ''}`
                  : 'text-[#6E645E] hover:text-[#1E1916] group'
              }`}
              aria-label={tab.label}
            >
              <div className="relative">
                <Icon
                  className={`w-4 h-4 transition-colors ${
                    isActive
                      ? 'text-[#FCFBF8]'
                      : 'text-[#6E645E] group-hover:text-[#1E1916]'
                  }`}
                />
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    key={`dock-${tab.id}-${tab.badge}`}
                    className="absolute -top-1.5 -right-2.5 bg-[#B85D2B] text-white font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.2 rounded-full leading-none ptw-badge-bump"
                  >
                    {tab.badge}
                  </span>
                )}
              </div>
              <span
                className={`text-[10.5px] tracking-tight mt-0.5 whitespace-nowrap ${
                  isActive
                    ? 'font-semibold text-[#FCFBF8]'
                    : 'font-medium text-[#6E645E] group-hover:text-[#1E1916]'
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
