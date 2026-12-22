'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useCart } from '@/components/cart/CartProvider';
import { Header } from '@/components/layout/Header';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { StickyCartBar } from '@/components/layout/StickyCartBar';
import { StoreStatusProvider } from '@/components/layout/StoreStatusContext';
import { STORE_ADDRESS } from '@/lib/config/brand';
import type { StoreStatusDto } from '@/lib/types/domain';

interface PublicShellProps {
  initialStoreStatus: StoreStatusDto | null;
  children: ReactNode;
}

export function PublicShell({
  initialStoreStatus,
  children,
}: PublicShellProps) {
  const pathname = usePathname() ?? '/';
  const { totalItems, isHydrated } = useCart();
  const hasStickyBar =
    isHydrated &&
    totalItems > 0 &&
    (pathname === '/' || pathname.startsWith('/menu'));

  return (
    <StoreStatusProvider initialStoreStatus={initialStoreStatus}>
      <div className="flex min-h-screen flex-col bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-[var(--ptw-radius-md)] focus:bg-[var(--color-bg-anchor)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--color-text-on-anchor)]"
        >
          Langsung ke konten utama
        </a>

        <Header />

        <main
          id="main-content"
          className={`flex-1 ${
            hasStickyBar ? 'pb-40 md:pb-24' : 'pb-24 md:pb-12'
          }`}
        >
          {children}
        </main>

        <footer
          className={`border-t border-[var(--color-border)] bg-[var(--color-bg-surface)] pt-8 ${
            hasStickyBar ? 'pb-40 md:pb-8' : 'pb-28 md:pb-8'
          }`}
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <p className="font-display text-base font-bold text-[var(--color-text-primary)]">
                Patawi Coffee Roastery
              </p>
              <p className="text-sm text-[var(--color-text-secondary)]">
                {STORE_ADDRESS}
              </p>
            </div>
            <nav
              aria-label="Tautan cepat footer"
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] px-2.5 font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              >
                Katalog
              </Link>
              <Link
                href="/menu"
                className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] px-2.5 font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              >
                QR Menu Kedai
              </Link>
              <Link
                href="/account"
                className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] px-2.5 font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              >
                Akun Member
              </Link>
              <Link
                href="/cart"
                className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] px-2.5 font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              >
                Keranjang
              </Link>
            </nav>
          </div>
        </footer>

        <StickyCartBar />
        <MobileBottomNav />
      </div>
    </StoreStatusProvider>
  );
}
