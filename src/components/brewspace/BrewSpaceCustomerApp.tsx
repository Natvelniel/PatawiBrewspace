'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle } from '@phosphor-icons/react';
import { useBrewSpace } from '@/context/BrewSpaceProvider';
import { BrewSpaceHeader } from './BrewSpaceHeader';
import { BrewSpaceBottomNav } from './BrewSpaceBottomNav';
import { BrewSpaceFooter } from './BrewSpaceFooter';
import { HomeView } from './HomeView';
import { CatalogView } from './CatalogView';
import { CartView } from './CartView';
import { TrackingView } from './TrackingView';
import { ProfileView } from './ProfileView';
import { ProductDetailModal } from './ProductDetailModal';
import { GrindGuideModal } from './GrindGuideModal';
import { AuthModal } from './AuthModal';
import { FilterModal } from './FilterModal';
import { BrewSpaceIntroLoader } from './BrewSpaceIntroLoader';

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
  const [introReady, setIntroReady] = useState(false);
  const handleRevealStart = useCallback(() => {
    setIntroReady(true);
  }, []);

  const isAnyModalOpen =
    Boolean(selectedProductModal) ||
    showAuthModal ||
    showFilterModal ||
    showGrindGuide;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  useEffect(() => {
    if (!isAnyModalOpen) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isAnyModalOpen]);

  return (
    <div
      ref={topRef}
      data-intro-ready={introReady ? 'true' : 'false'}
      className="min-h-screen w-full ptw-roastery-bg text-[var(--color-text-primary)] flex flex-col"
    >
      <BrewSpaceIntroLoader onRevealStart={handleRevealStart} />
      <div
        className="min-h-screen w-full flex flex-col ptw-stage"
        aria-hidden={isAnyModalOpen || undefined}
      >
        <BrewSpaceHeader />

        <main
          className={`flex-1 w-full ${
            activeTab === 'home' ? '' : 'max-w-6xl mx-auto'
          }`}
        >
          <div key={activeTab} className="ptw-tab-enter min-h-full">
            {activeTab === 'home' && <HomeView />}
            {activeTab === 'catalog' && <CatalogView />}
            {activeTab === 'cart' && <CartView />}
            {activeTab === 'tracking' && <TrackingView />}
            {activeTab === 'profile' && <ProfileView />}
          </div>
        </main>

        <BrewSpaceFooter />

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
          className="fixed top-20 left-1/2 z-[60] ptw-surface-espresso text-[var(--color-text-on-anchor)] px-4 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 ptw-toast-in max-w-[92%]"
        >
          <CheckCircle
            size={18}
            weight="fill"
            className="text-[var(--ptw-crema-300)] shrink-0"
            aria-hidden="true"
          />
          <span className="leading-snug">{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
