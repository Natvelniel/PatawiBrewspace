'use client';

import {
  Clock,
  ShoppingBag,
  Storefront,
  User,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '@/components/cart/CartProvider';
import { useStoreStatus } from '@/components/layout/StoreStatusContext';
import type { StoreStatusDto } from '@/lib/types/domain';

interface HeaderProps {
  storeStatus?: StoreStatusDto | null;
}

const DESKTOP_LINKS = [
  { href: '/?tab=catalog', label: 'Katalog' },
  { href: '/?tab=tracking', label: 'Pesanan' },
] as const;

export function Header({ storeStatus: storeStatusProp }: HeaderProps) {
  const pathname = usePathname() ?? '/';
  const { totalItems, isHydrated } = useCart();
  const { storeStatus: contextStoreStatus } = useStoreStatus();
  const storeStatus =
    storeStatusProp !== undefined ? storeStatusProp : contextStoreStatus;

  const isNavActive = (href: string) => {
    if (href === '/?tab=catalog') return pathname === '/';
    if (href === '/?tab=tracking') {
      return pathname.startsWith('/orders') || pathname.startsWith('/account');
    }
    return pathname === href;
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[var(--color-bg-surface)]">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-6">
          <Link
            href="/"
            className="inline-flex min-h-[44px] min-w-0 items-center gap-2.5 rounded-[var(--ptw-radius-sm)] pr-2 transition-opacity duration-150 hover:opacity-85"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="32" height="32" rx="8" fill="#3E2723" />
              <ellipse
                cx="16"
                cy="16"
                rx="7.5"
                ry="5"
                transform="rotate(-24 16 16)"
                fill="#F5EDE4"
              />
              <path
                d="M11 18.5C14.5 16.8 17.5 15.2 21 13.5"
                stroke="#D99B52"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <span className="flex flex-col">
              <span className="font-display text-lg font-bold leading-none tracking-tight text-[var(--color-text-primary)]">
                PATAWI
              </span>
              <span className="text-[10px] font-medium tracking-[0.04em] text-[var(--color-text-secondary)]">
                COFFEE ROASTERY
              </span>
            </span>
          </Link>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
            {DESKTOP_LINKS.map((item) => {
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] px-3 text-sm transition-colors duration-150 ${
                    active
                      ? 'bg-[var(--color-bg-canvas)] font-semibold text-[var(--color-text-accent)]'
                      : 'font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-canvas)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {storeStatus !== null && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-[var(--ptw-radius-sm)] px-2.5 py-1 text-xs font-semibold ${
                storeStatus.is_open
                  ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
                  : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
              }`}
            >
              {storeStatus.is_open ? (
                <>
                  <Storefront size={14} weight="bold" aria-hidden="true" />
                  <span>Buka</span>
                </>
              ) : (
                <>
                  <Clock size={14} weight="bold" aria-hidden="true" />
                  <span>Tutup</span>
                </>
              )}
            </span>
          )}

          <Link
            href="/?tab=profile"
            aria-label="Akun dan status member"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/40 bg-[var(--color-bg-surface)] px-2.5 text-sm font-medium text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
          >
            <User size={18} aria-hidden="true" />
            <span className="hidden sm:inline">Akun</span>
          </Link>

          <Link
            href="/?tab=cart"
            aria-label={
              isHydrated && totalItems > 0
                ? `Keranjang belanja, ${totalItems} item`
                : 'Keranjang belanja'
            }
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-[var(--ptw-radius-md)] bg-[var(--btn-secondary-bg)] px-3 text-sm font-semibold text-[var(--btn-secondary-fg)] transition-colors duration-150 hover:bg-[var(--color-bg-anchor-deep)]"
          >
            <ShoppingBag
              size={18}
              weight={isHydrated && totalItems > 0 ? 'fill' : 'regular'}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Keranjang</span>
            {isHydrated && totalItems > 0 && (
              <span className="inline-flex min-w-[22px] items-center justify-center rounded-[var(--ptw-radius-sm)] bg-[var(--btn-primary-bg)] px-1.5 py-0.5 text-xs font-bold tabular-nums text-[var(--btn-primary-fg)]">
                {totalItems}
              </span>
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}
