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
  const {
    activeTab,
    toastMessage,
    selectedProductModal,
    showAuthModal,
    showFilterModal,
    showGrindGuide,
  } = useBrewSpace();
  const topRef = useRef<HTMLDivElement>(null);

  const isProductFocused = Boolean(selectedProductModal);
  const isAnyModalOpen =
    isProductFocused || showAuthModal || showFilterModal || showGrindGuide;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  useEffect(() => {
    if (!isAnyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isAnyModalOpen]);

  return (
    <div
      ref={topRef}
      className="min-h-screen w-full ptw-roastery-bg text-[#26160F] flex flex-col selection:bg-[#C86826] selection:text-white"
    >
      <div
        className={`min-h-screen w-full flex flex-col ptw-stage ${
          isProductFocused ? 'ptw-stage-blurred' : ''
        }`}
        aria-hidden={isProductFocused || undefined}
      >
        <BrewSpaceHeader />

        <main className="flex-1 w-full max-w-6xl mx-auto">
          <div key={activeTab} className="ptw-tab-enter min-h-full">
            {activeTab === 'home' && <HomeView />}
            {activeTab === 'catalog' && <CatalogView />}
            {activeTab === 'cart' && <CartView />}
            {activeTab === 'tracking' && <TrackingView />}
            {activeTab === 'profile' && <ProfileView />}
          </div>
        </main>

        <BrewSpaceBottomNav />
      </div>

      <ProductDetailModal />
      <GrindGuideModal />
      <AuthModal />
      <FilterModal />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 z-50 ptw-surface-espresso text-[#FAF7F2] px-4 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2.5 ptw-toast-in max-w-[90%]"
        >
          <Sparkles className="w-4 h-4 text-[#FDB882] shrink-0" />
          <span className="leading-snug">{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
