'use client';

import { WarningCircle } from '@phosphor-icons/react';
import type { StoreStatusDto } from '@/lib/types/domain';

interface StoreStatusBannerProps {
  storeStatus: StoreStatusDto | null;
}

export function StoreStatusBanner({ storeStatus }: StoreStatusBannerProps) {
  if (!storeStatus || storeStatus.is_open) {
    return null;
  }

  return (
    <section
      aria-label="Status operasional toko"
      role="status"
      className="border-b border-[var(--color-danger)]/25 bg-[var(--color-danger-bg)] text-[var(--color-danger)]"
    >
      <div className="mx-auto flex max-w-6xl items-start gap-3 px-4 py-3 sm:px-6">
        <WarningCircle
          size={20}
          weight="bold"
          aria-hidden="true"
          className="mt-0.5 shrink-0"
        />
        <div className="min-w-0 text-sm">
          <p className="font-semibold">Roastery sedang tutup sementara</p>
          <p className="mt-0.5 leading-relaxed">
            {storeStatus.closed_message} Katalog tetap dapat dilihat, namun
            pemesanan baru ditutup sementara hingga toko dibuka kembali.
          </p>
        </div>
      </div>
    </section>
  );
}
