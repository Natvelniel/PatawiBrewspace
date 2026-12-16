'use client';

import React from 'react';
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

  return (
    <nav
      aria-label="Navigasi Bawah Mobile"
      className="fixed bottom-0 left-0 right-0 md:hidden z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom,12px))] pointer-events-none select-none"
    >
      <div className="pointer-events-auto max-w-md mx-auto rounded-full ptw-surface-espresso px-2 py-1.5 backdrop-blur-xl flex items-center justify-around">
        {customerTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;

          if (isActive) {
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="flex flex-col items-center justify-center bg-[#FDB882] text-[#26160F] px-3.5 py-1.5 rounded-full shadow-sm transition-all duration-200 cursor-pointer min-w-[60px] min-h-[44px] active:scale-[0.96]"
                aria-label={tab.label}
              >
                <div className="relative">
                  <Icon className="w-4 h-4 text-[#26160F]" />
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span
                      key={`dock-active-${tab.id}-${tab.badge}`}
                      className="absolute -top-1.5 -right-2.5 bg-[#26160F] text-[#FDB882] font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.2 rounded-full border border-[#FDB882]/40 leading-none shadow-xs ptw-badge-bump"
                    >
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10.5px] font-bold tracking-tight mt-0.5 text-[#26160F] whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="flex flex-col items-center justify-center text-[#E5D7CE]/80 hover:text-white active:scale-[0.96] px-2.5 py-1.5 rounded-full transition-all duration-150 cursor-pointer group min-w-[54px] min-h-[44px]"
              aria-label={tab.label}
            >
              <div className="relative">
                <Icon className="w-4 h-4 text-[#E5D7CE]/80 group-hover:text-white transition-colors" />
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    key={`dock-idle-${tab.id}-${tab.badge}`}
                    className="absolute -top-1.5 -right-2.5 bg-[#C86826] text-white font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.2 rounded-full leading-none shadow-xs ptw-badge-bump"
                  >
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[10.5px] font-medium tracking-tight mt-0.5 text-[#E5D7CE]/80 group-hover:text-white whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
