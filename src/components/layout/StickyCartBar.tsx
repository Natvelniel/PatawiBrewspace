'use client';

import { ShoppingBag } from '@phosphor-icons/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '@/components/cart/CartProvider';
import { useStoreStatus } from '@/components/layout/StoreStatusContext';
import { formatRupiah } from '@/lib/format';
import type { StoreStatusDto } from '@/lib/types/domain';

interface StickyCartBarProps {
  storeStatus?: StoreStatusDto | null;
}

export function StickyCartBar({
  storeStatus: storeStatusProp,
}: StickyCartBarProps) {
  const pathname = usePathname() ?? '/';
  const { totalItems, activeSubtotal, isMemberActive, isHydrated } = useCart();
  const { storeStatus: contextStoreStatus } = useStoreStatus();
  const storeStatus =
    storeStatusProp !== undefined ? storeStatusProp : contextStoreStatus;

  const isCatalogRoute = pathname === '/' || pathname.startsWith('/menu');
  if (!isHydrated || totalItems <= 0 || !isCatalogRoute) {
    return null;
  }

  const isClosed = storeStatus?.is_open === false;
  const actionHref = isClosed ? '/cart' : '/checkout';
  const actionLabel = isClosed ? 'Lihat Keranjang' : 'Checkout';

  return (
    <aside
      aria-label="Ringkasan keranjang belanja"
      className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 md:inset-x-auto md:bottom-5 md:right-6 md:min-w-[360px]"
    >
      <div className="flex items-center justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-accent)]/40 bg-[var(--color-bg-anchor)] px-4 py-3 text-[var(--color-text-on-anchor)] shadow-[var(--ptw-shadow-float)]">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-anchor-deep)] text-[var(--color-accent)]">
            <ShoppingBag size={20} weight="fill" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-on-anchor)]/85">
              <span className="font-medium tabular-nums">{totalItems} item</span>
              {isMemberActive && (
                <span className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-anchor-deep)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-accent)]">
                  Harga Member
                </span>
              )}
              {isClosed && (
                <span className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-danger-bg)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-danger)]">
                  Toko Tutup
                </span>
              )}
            </div>
            <p className="text-base font-bold tabular-nums text-[var(--color-text-on-anchor)]">
              {formatRupiah(activeSubtotal)}
            </p>
          </div>
        </div>

        <Link
          href={actionHref}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
        >
          {actionLabel}
        </Link>
      </div>
    </aside>
  );
}
