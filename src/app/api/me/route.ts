import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { getMyProfile, MemberServiceError } from '@/lib/services/member';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  try {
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
