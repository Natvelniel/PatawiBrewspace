import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { enforceRateLimit } from '@/lib/services/request-context';
import {
  getMyProfile,
  MemberServiceError,
  updateMyProfile,
} from '@/lib/services/member';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'me-read',
      limit: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const profile = await getMyProfile(request);
    return NextResponse.json(profile, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err instanceof AuthError || err instanceof MemberServiceError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('GET /api/me failed', err);
    return NextResponse.json(
      { error: 'Gagal memuat profil pengguna.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function PATCH(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'me-write',
      limit: 20,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const profile = await updateMyProfile(request);
    return NextResponse.json(profile, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err instanceof AuthError || err instanceof MemberServiceError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('PATCH /api/me failed', err);
    return NextResponse.json(
      { error: 'Gagal memperbarui profil pengguna.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
