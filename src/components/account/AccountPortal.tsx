'use client';

import { ArrowClockwise, SignOut, WarningCircle } from '@phosphor-icons/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AuthTabs, type SupabaseAuthLike } from '@/components/account/AuthTabs';
import { MembershipCard } from '@/components/account/MembershipCard';
import { OrderHistoryList } from '@/components/account/OrderHistoryList';
import { createSupabaseBrowserClient } from '@/lib/auth/supabase-browser';
import type { OrderDetail, UserProfileDto } from '@/lib/types/domain';

export interface AccountPortalProps {
  authState: 'guest' | 'unconfirmed' | 'authenticated' | 'error';
  initialProfile: UserProfileDto | null;
  approvedAt?: string | null;
  initialOrders: OrderDetail[];
  initialNextCursor: string | null;
  ordersError?: string | null;
  profileError?: string | null;
  authClient?: SupabaseAuthLike;
}

export function AccountPortal({
  authState,
  initialProfile,
  approvedAt = null,
  initialOrders,
  initialNextCursor,
  ordersError = null,
  profileError = null,
  authClient,
}: AccountPortalProps) {
  const router = useRouter();
  const [profileOverride, setProfileOverride] = useState<{
    base: UserProfileDto | null;
    next: UserProfileDto | null;
  } | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const profile =
    profileOverride && profileOverride.base === initialProfile
      ? profileOverride.next
      : initialProfile;

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    setSignOutError(null);

    try {
      const supabase =
        authClient ??
        (createSupabaseBrowserClient() as unknown as SupabaseAuthLike);
      if (!supabase.auth.signOut) {
        throw new Error('Fungsi keluar akun tidak tersedia.');
      }
      const { error } = await supabase.auth.signOut();
      if (error) {
        throw new Error(error.message);
      }
      router.refresh();
    } catch (err) {
      setSignOutError(
        err instanceof Error
          ? err.message
          : 'Gagal keluar dari akun. Silakan muat ulang halaman.',
      );
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 pt-5 sm:px-6 sm:pt-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-[var(--color-text-primary)] sm:text-3xl">
            Akun & Member B2B
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            {profile
              ? `${profile.fullName || profile.email} (${profile.email})`
              : 'Kelola status keanggotaan B2B dan riwayat pesanan lintas perangkat.'}
          </p>
        </div>

        {authState !== 'guest' && (
          <button
            type="button"
            disabled={isSigningOut}
            aria-busy={isSigningOut}
            onClick={handleSignOut}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
          >
            <SignOut size={18} aria-hidden="true" />
            <span>{isSigningOut ? 'Keluar...' : 'Keluar'}</span>
          </button>
        )}
      </div>

      {signOutError && (
        <div
          role="alert"
          className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-3.5 text-sm font-medium text-[var(--color-danger)]"
        >
          {signOutError}
        </div>
      )}

      {authState === 'guest' && (
        <div className="space-y-6">
          <AuthTabs authClient={authClient} />

          <section
            id="orders"
            aria-labelledby="guest-orders-heading"
            className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5"
          >
            <div className="space-y-1">
              <h2
                id="guest-orders-heading"
                className="font-display text-lg font-bold text-[var(--color-text-primary)]"
              >
                Riwayat & Pelacakan Pesanan
              </h2>
              <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Masuk untuk melihat riwayat pesanan akun, atau gunakan ID dan
                token untuk melacak pesanan tamu.
              </p>
            </div>
            <Link
              href="/orders/lookup"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
            >
              Lacak Pesanan Tamu
            </Link>
          </section>
        </div>
      )}

      {authState === 'unconfirmed' && (
        <div className="space-y-6">
          <section
            role="status"
            className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--color-warning)]/45 bg-[var(--color-warning-bg)] p-5 text-[var(--color-text-primary)]"
          >
            <div className="flex items-start gap-3">
              <WarningCircle
                size={22}
                weight="bold"
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-[var(--color-warning)]"
              />
              <div className="space-y-1.5 text-sm">
                <h2 className="font-display text-lg font-bold text-[var(--color-warning)]">
                  Email Belum Terverifikasi
                </h2>
                <p className="leading-relaxed">
                  Link verifikasi telah dikirim ke email Anda. Verifikasi email
                  terlebih dahulu sebelum mengajukan keanggotaan Member B2B atau
                  melihat riwayat pesanan.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => router.refresh()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
            >
              <ArrowClockwise size={16} aria-hidden="true" />
              <span>Periksa Status Verifikasi</span>
            </button>
          </section>

          <section
            id="orders"
            className="rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 text-sm text-[var(--color-text-secondary)]"
          >
            Riwayat pesanan akun akan tersedia setelah verifikasi email selesai.
          </section>
        </div>
      )}

      {authState === 'error' && (
        <section
          role="alert"
          className="space-y-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-5 text-sm text-[var(--color-danger)]"
        >
          <p className="font-semibold">
            {profileError || 'Gagal memuat data akun dari server.'}
          </p>
          <button
            type="button"
            onClick={() => router.refresh()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-canvas)]"
          >
            <ArrowClockwise size={14} aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </section>
      )}

      {authState === 'authenticated' && profile && (
        <div className="space-y-6">
          <MembershipCard
            profile={profile}
            approvedAt={approvedAt}
            onProfileUpdated={(nextProfile) =>
              setProfileOverride({ base: initialProfile, next: nextProfile })
            }
          />

          <OrderHistoryList
            initialOrders={initialOrders}
            initialNextCursor={initialNextCursor}
            initialError={ordersError}
          />
        </div>
      )}
    </div>
  );
}
