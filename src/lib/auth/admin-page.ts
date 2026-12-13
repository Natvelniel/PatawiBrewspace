import { mapUserProfileRow, type UserProfileRow } from '@/lib/auth/guards';
import { getVerifiedAuthActor } from '@/lib/auth/supabase-server';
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

export async function resolveAdminPageAccess(): Promise<AdminPageAccessResult> {
  const showBetaLogs = isBetaLogsEnabled();

  let verifiedActor: { userId: string; emailConfirmed: boolean } | null = null;
  try {
    verifiedActor = await getVerifiedAuthActor();
  } catch {
    verifiedActor = null;
  }

  if (!verifiedActor) {
    return { status: 'unauthenticated', showBetaLogs };
  }

  if (!verifiedActor.emailConfirmed) {
    return { status: 'unconfirmed', showBetaLogs };
  }

  try {
    const sql = getSql();
    const rows = await sql<UserProfileRow[]>`
      SELECT
        id, email, full_name, phone_wa, role, member_status, member_tier, business_name
      FROM public.user_profiles
      WHERE id = ${verifiedActor.userId}::uuid
      LIMIT 1
    `;
    const row = rows[0];
    if (!row || (row.role !== 'admin' && row.role !== 'owner')) {
      return { status: 'forbidden', showBetaLogs };
    }
    return {
      status: 'authorized',
      actor: mapUserProfileRow(row, true),
      showBetaLogs,
    };
  } catch (err) {
    console.error('resolveAdminPageAccess DB query failed', err);
    return { status: 'db_unavailable', showBetaLogs };
  }
}
