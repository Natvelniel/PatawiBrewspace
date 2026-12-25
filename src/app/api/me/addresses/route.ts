import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { enforceRateLimit } from '@/lib/services/request-context';
import {
  createMyAddress,
  listMyAddresses,
  MemberServiceError,
} from '@/lib/services/member';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'me-addr-read',
      limit: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const addresses = await listMyAddresses(request);
    return NextResponse.json(
      { items: addresses },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    if (err instanceof AuthError || err instanceof MemberServiceError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('GET /api/me/addresses failed', err);
    return NextResponse.json(
      { error: 'Gagal memuat daftar alamat.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'me-addr-write',
      limit: 20,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const created = await createMyAddress(request);
    return NextResponse.json(created, {
      status: 201,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err instanceof AuthError || err instanceof MemberServiceError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('POST /api/me/addresses failed', err);
    return NextResponse.json(
      { error: 'Gagal menyimpan alamat baru.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
