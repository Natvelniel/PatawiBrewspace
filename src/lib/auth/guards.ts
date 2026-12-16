import type postgres from 'postgres';
import { getVerifiedAuthActor } from '@/lib/auth/supabase-server';
import { getSql } from '@/lib/db/client';
import type { AuthActor } from '@/lib/services/request-context';
import type { MemberStatus, UserProfileDto, UserRole } from '@/lib/types/domain';

export class AuthError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'AuthError';
    this.statusCode = statusCode;
  }
}

export interface AuthGuardDeps {
  sql?: postgres.Sql;
  resolveActor?: (request?: Request) => Promise<AuthActor | null>;
}

export interface UserProfileRow {
  id: string;
  email: string;
  full_name: string;
  phone_wa: string | null;
  role: UserRole;
  member_status: MemberStatus;
  member_tier: string;
  business_name: string | null;
  loyalty_points?: number;
  avatar_url?: string | null;
  courier_vehicle?: string | null;
  courier_plate?: string | null;
  courier_status?: 'available' | 'busy' | 'offline';
}

export function mapUserProfileRow(
  row: UserProfileRow,
  emailConfirmed = true,
): UserProfileDto {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name ?? '',
    phoneWa: row.phone_wa ?? null,
    role: row.role,
    memberStatus: row.member_status,
    memberTier: row.member_tier,
    businessName: row.business_name ?? null,
    emailConfirmed,
    ...(row.loyalty_points !== undefined
      ? { loyaltyPoints: Number(row.loyalty_points) }
      : {}),
    ...(row.avatar_url !== undefined ? { avatarUrl: row.avatar_url } : {}),
    ...(row.courier_vehicle !== undefined
      ? { courierVehicle: row.courier_vehicle }
      : {}),
    ...(row.courier_plate !== undefined
      ? { courierPlate: row.courier_plate }
      : {}),
    ...(row.courier_status !== undefined
      ? { courierStatus: row.courier_status }
      : {}),
  };
}

/**
 * Require a verified, email-confirmed Supabase user with an existing Postgres profile.
 */
export async function requireUser(
  request?: Request,
  deps?: AuthGuardDeps,
): Promise<UserProfileDto> {
  const resolveActor = deps?.resolveActor ?? getVerifiedAuthActor;
  const actor = await resolveActor(request);
  if (!actor) {
    throw new AuthError(
      401,
      'Autentikasi diperlukan. Silakan masuk terlebih dahulu.',
    );
  }

  if (!actor.emailConfirmed) {
    throw new AuthError(
      403,
      'Email belum dikonfirmasi. Silakan verifikasi email Anda terlebih dahulu.',
    );
  }

  const sql = deps?.sql ?? getSql();
  const rows = await sql<UserProfileRow[]>`
    SELECT
      id, email, full_name, phone_wa, role, member_status, member_tier, business_name,
      loyalty_points, avatar_url, courier_vehicle, courier_plate, courier_status
    FROM public.user_profiles
    WHERE id = ${actor.userId}::uuid
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) {
    throw new AuthError(403, 'Profil pengguna tidak ditemukan.');
  }

  return mapUserProfileRow(row, true);
}

/**
 * Require an authenticated user whose Postgres profile holds admin or owner role.
 */
export async function requireAdmin(
  request?: Request,
  deps?: AuthGuardDeps,
): Promise<UserProfileDto> {
  const profile = await requireUser(request, deps);
  if (profile.role !== 'admin' && profile.role !== 'owner') {
    throw new AuthError(403, 'Akses ditolak. Diperlukan hak akses admin.');
  }
  return profile;
}

/**
 * Require an authenticated user whose Postgres profile holds delivery, admin, or owner role.
 */
export async function requireDelivery(
  request?: Request,
  deps?: AuthGuardDeps,
): Promise<UserProfileDto> {
  const profile = await requireUser(request, deps);
  if (
    profile.role !== 'delivery' &&
    profile.role !== 'admin' &&
    profile.role !== 'owner'
  ) {
    throw new AuthError(403, 'Akses ditolak. Diperlukan hak akses kurir DO.');
  }
  return profile;
}

export interface AdminActorDeps extends AuthGuardDeps {
  actor?: UserProfileDto;
  requireAdminFn?: (
    request?: Request,
    deps?: AuthGuardDeps,
  ) => Promise<UserProfileDto>;
  request?: Request;
}

export async function resolveAdminActor(
  deps?: AdminActorDeps,
): Promise<UserProfileDto> {
  const actor = deps?.actor
    ? deps.actor
    : await (deps?.requireAdminFn ?? requireAdmin)(deps?.request, {
        sql: deps?.sql,
        resolveActor: deps?.resolveActor,
      });

  if (actor.role !== 'admin' && actor.role !== 'owner') {
    throw new AuthError(403, 'Akses ditolak. Diperlukan hak akses admin.');
  }
  return actor;
}
