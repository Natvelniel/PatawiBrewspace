'use client';

import React from 'react';
import Link from 'next/link';
import { Bell, Bike, Flame, LogIn } from 'lucide-react';
import {
  useBrewSpace,
  type BrewActiveTab,
} from '@/context/BrewSpaceProvider';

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

  return (
    <header className="sticky top-0 z-30 bg-[#FAF7F2]/95 backdrop-blur-xl border-b border-[#ECE4DA]/80 px-4 sm:px-6 py-3 transition-colors select-none shrink-0 shadow-[0_2px_10px_rgba(38,22,15,0.03)]">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="flex flex-col">
            <span className="font-serif text-[22px] font-bold text-[#26160F] tracking-tight leading-none">
              Patawi
            </span>
            <span className="font-serif text-[15px] font-medium text-[#865225] tracking-tight leading-none mt-0.5">
              BrewSpace
            </span>
          </div>
          <span className="hidden lg:inline-block text-[11px] font-semibold text-[#865225] bg-[#FDF3EB] border border-[#FDB882]/40 px-2.5 py-0.5 rounded-full">
            Senopati Roastery
          </span>
        </button>

        {/* Desktop Primary Tabs (Full Responsive Web Navigation) */}
        <nav
          aria-label="Navigasi Utama"
          className="hidden md:flex items-center gap-1 bg-[#EFE8E0]/80 p-1 rounded-2xl border border-[#ECE4DA]"
        >
          {desktopTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-3.5 py-2 rounded-xl text-xs transition-all cursor-pointer flex items-center gap-1.5 min-h-[38px] ${
                  isActive
                    ? 'bg-[#26160F] text-[#FDB882] font-bold shadow-xs'
                    : 'text-[#5C4D46] hover:text-[#26160F] hover:bg-white/60 font-semibold'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="bg-[#C86826] text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full leading-tight">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Actions: Role-gated Portals, Notifications, Auth */}
        <div className="flex items-center gap-2">
          {isAdminRole && (
            <Link
              href="/admin"
              className="hidden sm:inline-flex items-center gap-1.5 bg-[#26160F] hover:bg-[#3E2419] text-[#FDB882] px-3 py-1.5 rounded-full text-[11px] font-bold border border-[#382015] shadow-xs transition-colors min-h-[36px]"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Admin Roastery</span>
            </Link>
          )}
          {isDeliveryRole && (
            <Link
              href="/delivery"
              className="hidden sm:inline-flex items-center gap-1.5 bg-[#865225] hover:bg-[#6E421D] text-white px-3 py-1.5 rounded-full text-[11px] font-bold shadow-xs transition-colors min-h-[36px]"
            >
              <Bike className="w-3.5 h-3.5 text-[#FDB882]" />
              <span>Kurir DO</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => {
              setActiveTab('tracking');
              showToast(`Anda memiliki ${activeOrdersCount} pesanan aktif`);
            }}
            className="relative w-9 h-9 rounded-full text-[#5C4D46] hover:bg-[#EFE8E0] hover:text-[#26160F] flex items-center justify-center transition-colors cursor-pointer"
            title="Notifikasi Pesanan"
            aria-label="Notifikasi Pesanan"
          >
            <Bell className="w-4 h-4" />
            {activeOrdersCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 bg-[#C86826] rounded-full ring-2 ring-[#FAF7F2]" />
            )}
          </button>

          {isLoggedIn && currentUser ? (
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="flex items-center gap-2 p-1 pl-2.5 pr-1 rounded-full bg-[#EFE8E0]/80 hover:bg-[#E5DCD2] border border-[#ECE4DA] transition-all cursor-pointer active:scale-95 min-h-[38px]"
              title="Kelola Akun"
            >
              <span className="text-[11px] font-bold text-[#26160F] max-w-[90px] truncate hidden sm:inline">
                {(currentUser.fullName || currentUser.email).split(' ')[0]}
              </span>
              <div className="w-7 h-7 rounded-full overflow-hidden border border-[#C86826] shadow-2xs shrink-0 bg-[#FAF7F2]">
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
              className="flex items-center gap-1.5 bg-[#26160F] hover:bg-[#3E2419] text-[#FDB882] px-3.5 py-2 rounded-full text-xs font-bold shadow-xs cursor-pointer active:scale-95 transition-all min-h-[38px]"
            >
              <LogIn className="w-3.5 h-3.5" /> Masuk
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
