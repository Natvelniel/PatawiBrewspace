'use client';

import { SealCheck } from '@phosphor-icons/react';
import Link from 'next/link';

interface MemberBannerProps {
  isMemberActive: boolean;
}

export function MemberBanner({ isMemberActive }: MemberBannerProps) {
  if (!isMemberActive) {
    return null;
  }

  return (
    <section
      aria-label="Status keanggotaan member B2B"
      className="border-b border-[var(--color-accent)]/35 bg-[var(--color-bg-anchor-deep)] text-[var(--color-text-on-anchor)]"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-2.5 text-sm">
          <SealCheck
            size={20}
            weight="fill"
            aria-hidden="true"
            className="shrink-0 text-[var(--color-accent)]"
          />
          <p>
            <span className="font-semibold text-[var(--color-accent)]">
              Harga Member B2B Aktif
            </span>{' '}
            <span className="text-[var(--color-text-on-anchor)]/90">
              Tarif khusus mitra diterapkan langsung pada seluruh varian kopi.
            </span>
          </p>
        </div>
        <Link
          href="/account"
          className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] px-2.5 text-xs font-semibold text-[var(--color-accent)] underline underline-offset-4 hover:text-[var(--color-text-on-anchor)]"
        >
          Lihat Akun Member
        </Link>
      </div>
    </section>
  );
}
