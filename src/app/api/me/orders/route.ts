import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { enforceRateLimit } from '@/lib/services/request-context';
import { getMyOrders, MemberServiceError } from '@/lib/services/member';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  const limited = await enforceRateLimit(request, {
    prefix: 'me-orders-read',
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const result = await getMyOrders(request);
    return NextResponse.json(result, {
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
    console.error('GET /api/me/orders failed', err);
    return NextResponse.json(
      { error: 'Gagal memuat riwayat pesanan.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
