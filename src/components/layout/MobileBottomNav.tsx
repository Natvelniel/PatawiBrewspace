'use client';

import {
  CoffeeBean,
  QrCode,
  Receipt,
  ShoppingBag,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '@/components/cart/CartProvider';
import { useStoreStatus } from '@/components/layout/StoreStatusContext';
import type { StoreStatusDto } from '@/lib/types/domain';

interface MobileBottomNavProps {
  storeStatus?: StoreStatusDto | null;
}

export function MobileBottomNav({
  storeStatus: storeStatusProp,
}: MobileBottomNavProps) {
  const pathname = usePathname() ?? '/';
  const { totalItems, isHydrated } = useCart();
  const { storeStatus: contextStoreStatus } = useStoreStatus();
  const storeStatus =
    storeStatusProp !== undefined ? storeStatusProp : contextStoreStatus;

  const items = [
    {
      href: '/',
      label: 'Katalog',
      active: pathname === '/',
      icon: CoffeeBean,
    },
    {
      href: '/menu',
      label: 'QR Menu',
      active: pathname.startsWith('/menu'),
      icon: QrCode,
    },
    {
      href: '/account#orders',
      label: 'Pesanan',
      active: pathname.startsWith('/account') || pathname.startsWith('/orders'),
      icon: Receipt,
    },
    {
      href: '/cart',
      label: 'Keranjang',
      active: pathname.startsWith('/cart') || pathname.startsWith('/checkout'),
      icon: ShoppingBag,
      badge: isHydrated && totalItems > 0 ? totalItems : 0,
    },
  ] as const;

  return (
    <nav
      aria-label="Navigasi bawah ponsel"
      data-store-open={storeStatus ? String(storeStatus.is_open) : 'unknown'}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--color-border)] bg-[var(--color-bg-surface)] pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="grid grid-cols-4">
        {items.map((item) => {
          const Icon = item.icon;
          const badge = 'badge' in item ? item.badge : 0;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-1 border-t-2 px-1 py-1.5 text-xs transition-colors duration-150 ${
                item.active
                  ? 'border-[var(--color-accent)] font-semibold text-[var(--color-text-accent)]'
                  : 'border-transparent font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  size={22}
                  weight={item.active ? 'fill' : 'regular'}
                  aria-hidden="true"
                />
                {badge > 0 && (
                  <span className="absolute -right-3 -top-1.5 inline-flex min-w-[18px] items-center justify-center rounded-[var(--ptw-radius-sm)] bg-[var(--btn-primary-bg)] px-1 text-[11px] font-bold leading-tight tabular-nums text-[var(--btn-primary-fg)]">
                    {badge}
                  </span>
                )}
              </span>
              <span className="leading-none">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
