'use client';

import {
  ClockCountdown,
  Prohibit,
  SealCheck,
  Storefront,
  User,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { useState } from 'react';
import { MemberRequestForm } from '@/components/account/MemberRequestForm';
import { formatIndonesianDate } from '@/lib/format';
import type { UserProfileDto } from '@/lib/types/domain';

export interface MembershipCardProps {
  profile: UserProfileDto;
  approvedAt?: string | null;
  onProfileUpdated?: (nextProfile: UserProfileDto) => void;
}

export function MembershipCard({
  profile,
  approvedAt,
  onProfileUpdated,
}: MembershipCardProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);

  const handleSuccess = (updated: UserProfileDto) => {
    setIsFormOpen(false);
    onProfileUpdated?.(updated);
  };

  if (profile.memberStatus === 'active') {
    return (
      <section
        aria-labelledby="membership-heading"
        className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--color-accent)]/50 bg-[var(--color-bg-anchor)] p-5 text-[var(--color-text-on-anchor)] sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-accent)] text-[var(--color-text-primary)]">
              <SealCheck size={22} weight="fill" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2
                id="membership-heading"
                className="font-display text-xl font-bold text-[var(--color-text-on-anchor)]"
              >
                Status: Member B2B Aktif
              </h2>
              <p className="text-sm text-[var(--color-text-on-anchor)]/90">
                Harga khusus mitra B2B diterapkan langsung di seluruh katalog
                dan checkout.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center rounded-[var(--ptw-radius-sm)] bg-[var(--color-accent)] px-2.5 py-1 text-xs font-bold text-[var(--color-text-primary)]">
            Tier: {profile.memberTier}
          </span>
        </div>

        <dl className="grid grid-cols-1 gap-3 border-t border-[var(--color-text-on-anchor)]/20 pt-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-[var(--ptw-sand-200)]">
              Nama Usaha / Kedai
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--color-text-on-anchor)]">
              {profile.businessName || '-'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--ptw-sand-200)]">
              WhatsApp Mitra
            </dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-[var(--color-text-on-anchor)]">
              {profile.phoneWa || '-'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--ptw-sand-200)]">
              Disetujui Pada
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--color-text-on-anchor)]">
              {approvedAt ? formatIndonesianDate(approvedAt) : 'Aktif'}
            </dd>
          </div>
        </dl>

        <div className="pt-1">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
          >
            Belanja dengan Harga Member
          </Link>
        </div>
      </section>
    );
  }

  if (profile.memberStatus === 'pending') {
    return (
      <section
        aria-labelledby="membership-heading"
        className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--color-warning)]/45 bg-[var(--card-bg)] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-warning-bg)] text-[var(--color-warning)]">
              <ClockCountdown size={22} weight="bold" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2
                id="membership-heading"
                className="font-display text-xl font-bold text-[var(--color-text-primary)]"
              >
                Status: Menunggu Persetujuan Admin
              </h2>
              <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Pengajuan akun mitra Anda sedang ditinjau Admin Patawi. Selama
                menunggu persetujuan, tarif katalog dan checkout tetap harga
                Regular.
              </p>
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-3 rounded-[var(--ptw-radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)]/55 p-3.5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-[var(--color-text-secondary)]">
              Nama Usaha / Kedai
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--color-text-primary)]">
              {profile.businessName || '-'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--color-text-secondary)]">
              Nomor WhatsApp
            </dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-[var(--color-text-primary)]">
              {profile.phoneWa || '-'}
            </dd>
          </div>
        </dl>

        <div>
          <button
            type="button"
            aria-expanded={isFormOpen}
            onClick={() => setIsFormOpen((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-medium text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
          >
            {isFormOpen ? 'Tutup Formulir Pembaruan' : 'Perbarui Data Pengajuan'}
          </button>
        </div>

        {isFormOpen && (
          <MemberRequestForm
            initialFullName={profile.fullName}
            initialBusinessName={profile.businessName}
            initialPhoneWa={profile.phoneWa}
            onSuccess={handleSuccess}
            onCancel={() => setIsFormOpen(false)}
          />
        )}
      </section>
    );
  }

  if (profile.memberStatus === 'suspended') {
    return (
      <section
        aria-labelledby="membership-heading"
        className="space-y-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)]/45 p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
            <Prohibit size={22} weight="bold" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h2
              id="membership-heading"
              className="font-display text-xl font-bold text-[var(--color-danger)]"
            >
              Status: Keanggotaan Ditangguhkan
            </h2>
            <p className="text-sm leading-relaxed text-[var(--color-text-primary)]">
              Akses harga Member B2B untuk{' '}
              <strong>{profile.businessName || 'akun ini'}</strong> sedang
              ditangguhkan. Pembelian tetap dapat dilakukan dengan harga
              Regular. Hubungi admin Patawi untuk informasi lebih lanjut.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="membership-heading"
      className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-canvas)] text-[var(--color-text-accent)]">
            <User size={22} weight="bold" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h2
              id="membership-heading"
              className="font-display text-xl font-bold text-[var(--color-text-primary)]"
            >
              Status: Pelanggan Regular
            </h2>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Anda berbelanja dengan harga katalog Regular. Pengelola kedai kopi
              atau reseller dapat mengajukan akun Member B2B untuk tarif khusus
              setelah disetujui Admin.
            </p>
          </div>
        </div>
      </div>

      <div>
        <button
          type="button"
          aria-expanded={isFormOpen}
          onClick={() => setIsFormOpen((prev) => !prev)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
        >
          <Storefront size={18} weight="bold" aria-hidden="true" />
          <span>Ajukan Akun Member B2B / Reseller</span>
        </button>
      </div>

      {isFormOpen && (
        <MemberRequestForm
          initialFullName={profile.fullName}
          initialBusinessName={profile.businessName}
          initialPhoneWa={profile.phoneWa}
          onSuccess={handleSuccess}
          onCancel={() => setIsFormOpen(false)}
        />
      )}
    </section>
  );
}
