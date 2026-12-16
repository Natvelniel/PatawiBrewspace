'use client';

import React, { useEffect, useRef } from 'react';
import { Sparkles } from 'lucide-react';
import { useBrewSpace } from '@/context/BrewSpaceProvider';
import { BrewSpaceHeader } from './BrewSpaceHeader';
import { BrewSpaceBottomNav } from './BrewSpaceBottomNav';
import { HomeView } from './HomeView';
import { CatalogView } from './CatalogView';
import { CartView } from './CartView';
import { TrackingView } from './TrackingView';
import { ProfileView } from './ProfileView';
import { ProductDetailModal } from './ProductDetailModal';
import { GrindGuideModal } from './GrindGuideModal';
import { AuthModal } from './AuthModal';
import { FilterModal } from './FilterModal';

export const BrewSpaceCustomerApp: React.FC = () => {
  const { activeTab, toastMessage } = useBrewSpace();
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  return (
    <div
      ref={topRef}
      className="min-h-screen w-full bg-[#FAF7F2] text-[#26160F] flex flex-col selection:bg-[#C86826] selection:text-white"
    >
      <BrewSpaceHeader />

      <main className="flex-1 w-full max-w-6xl mx-auto">
        {activeTab === 'home' && <HomeView />}
        {activeTab === 'catalog' && <CatalogView />}
        {activeTab === 'cart' && <CartView />}
        {activeTab === 'tracking' && <TrackingView />}
        {activeTab === 'profile' && <ProfileView />}
      </main>

      <BrewSpaceBottomNav />

      <ProductDetailModal />
      <GrindGuideModal />
      <AuthModal />
      <FilterModal />

      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-[#26160F] text-[#FAF7F2] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xl border border-[#382015] rim-light-dark flex items-center gap-2.5 animate-in fade-in slide-in-from-top-3 max-w-[90%] text-center">
          <Sparkles className="w-4 h-4 text-[#FDB882] shrink-0" />
          <span className="leading-snug">{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
