import type { Metadata } from 'next';
import { AccountPortal } from '@/components/account/AccountPortal';
import { PublicShell } from '@/components/layout/PublicShell';
import { getVerifiedAuthActor } from '@/lib/auth/supabase-server';
import { getSql } from '@/lib/db/client';
import { getOptionalStoreStatus } from '@/lib/services/catalog';
import { getMyOrders, getMyProfile } from '@/lib/services/member';
import { toIsoString } from '@/lib/services/request-context';
import type { OrderDetail, UserProfileDto } from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Akun & Member B2B | Patawi Coffee Roastery',
  description:
    'Masuk atau daftar akun Patawi, pantau status Member B2B, dan lihat riwayat pesanan lintas perangkat.',
};

async function fetchApprovedAt(userId: string): Promise<string | null> {
  try {
    const sql = getSql();
    const rows = await sql<{ approved_at: string | Date | null }[]>`
      SELECT approved_at
      FROM public.user_profiles
      WHERE id = ${userId}::uuid
      LIMIT 1
    `;
    return toIsoString(rows[0]?.approved_at);
  } catch {
    return null;
  }
}

export default async function AccountPage() {
  const [storeStatus, actor] = await Promise.all([
    getOptionalStoreStatus(),
    getVerifiedAuthActor(),
  ]);

  let authState: 'guest' | 'unconfirmed' | 'authenticated' | 'error' = 'guest';
  let profile: UserProfileDto | null = null;
  let approvedAt: string | null = null;
  let orders: OrderDetail[] = [];
  let nextCursor: string | null = null;
  let ordersError: string | null = null;
  let profileError: string | null = null;

  if (actor) {
    if (!actor.emailConfirmed) {
      authState = 'unconfirmed';
    } else {
      try {
        const deps = { resolveActor: async () => actor };
        profile = await getMyProfile(undefined, deps);
        authState = 'authenticated';

        if (profile.memberStatus === 'active') {
          approvedAt = await fetchApprovedAt(profile.id);
        }

        try {
          const ordersPage = await getMyOrders(
            new Request('http://localhost/api/me/orders?limit=10'),
            deps,
          );
          orders = ordersPage.items;
          nextCursor = ordersPage.nextCursor;
        } catch (err) {
          console.error('AccountPage orders SSR failed', err);
          ordersError = 'Gagal memuat riwayat pesanan dari server.';
        }
      } catch (err) {
        console.error('AccountPage profile SSR failed', err);
        authState = 'error';
        profileError =
          err instanceof Error
            ? err.message
            : 'Gagal memuat profil akun dari server.';
      }
    }
  }

  return (
    <PublicShell initialStoreStatus={storeStatus}>
      <AccountPortal
        authState={authState}
        initialProfile={profile}
        approvedAt={approvedAt}
        initialOrders={orders}
        initialNextCursor={nextCursor}
        ordersError={ordersError}
        profileError={profileError}
      />
    </PublicShell>
  );
}
