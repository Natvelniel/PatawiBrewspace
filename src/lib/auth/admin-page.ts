import { cache } from 'react';
import { mapUserProfileRow, type UserProfileRow } from '@/lib/auth/guards';
import { getVerifiedAuthClaimsUserId } from '@/lib/auth/supabase-server';
import { getServerEnv } from '@/lib/config/env';
import { getSql } from '@/lib/db/client';
import type { UserProfileDto } from '@/lib/types/domain';

export type AdminPageAccessResult =
  | {
      status: 'authorized';
      actor: UserProfileDto;
      showBetaLogs: boolean;
    }
  | {
      status: 'unauthenticated' | 'unconfirmed' | 'forbidden' | 'db_unavailable';
      showBetaLogs: boolean;
    };

export function isBetaLogsEnabled(): boolean {
  try {
    return getServerEnv().APP_ENV !== 'production';
  } catch {
    return process.env.APP_ENV !== 'production';
  }
}

const resolveRolePageAccessCached = cache(
  async (roleKey: string): Promise<AdminPageAccessResult> => {
    return resolveRolePageAccess(roleKey.split(','));
  },
);

export async function resolveAdminPageAccess(): Promise<AdminPageAccessResult> {
  return resolveRolePageAccessCached('admin,owner');
}

export async function resolveDeliveryPageAccess(): Promise<AdminPageAccessResult> {
  return resolveRolePageAccessCached('delivery,admin,owner');
}

async function resolveRolePageAccess(
  allowedRoles: ReadonlyArray<string>,
): Promise<AdminPageAccessResult> {
  const showBetaLogs = isBetaLogsEnabled();

  let userId: string | null = null;
  try {
    userId = await getVerifiedAuthClaimsUserId();
  } catch {
    userId = null;
  }

  if (!userId) {
    return { status: 'unauthenticated', showBetaLogs };
  }

  try {
    const sql = getSql();
    const rows = await sql<(UserProfileRow & { email_confirmed: boolean })[]>`
      SELECT
        up.id, up.email, up.full_name, up.phone_wa, up.role, up.member_status, up.member_tier, up.business_name,
        up.loyalty_points, up.avatar_url, up.courier_vehicle, up.courier_plate, up.courier_status,
        (au.email_confirmed_at IS NOT NULL) AS email_confirmed
      FROM public.user_profiles up
      LEFT JOIN auth.users au ON au.id = up.id
      WHERE up.id = ${userId}::uuid
      LIMIT 1
    `;
    const row = rows[0];
    if (!row) {
      return { status: 'forbidden', showBetaLogs };
    }
    if (!row.email_confirmed) {
      return { status: 'unconfirmed', showBetaLogs };
    }
    if (!allowedRoles.includes(row.role)) {
      return { status: 'forbidden', showBetaLogs };
    }
    return {
      status: 'authorized',
      actor: mapUserProfileRow(row, true),
      showBetaLogs,
    };
  } catch (err) {
    console.error('resolveRolePageAccess DB query failed', err);
    return { status: 'db_unavailable', showBetaLogs };
  }
}
