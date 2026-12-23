import { NextResponse } from 'next/server';
import { getRateLimiter } from '@/lib/adapters/ratelimit';
import { assertRuntimeConfig } from '@/lib/config/env';
import {
  lookupOrderByToken,
  OrderStateError,
} from '@/lib/services/order-state';
import { getClientIp, parseJsonBody } from '@/lib/services/request-context';
import { orderLookupInputSchema } from '@/lib/validators/checkout';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const clientIp = getClientIp(request);
    const rl = await getRateLimiter().check({
      key: `order-lookup:${clientIp}`,
      limit: 30,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Terlalu banyak permintaan. Silakan coba lagi sebentar.' },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(rl.retryAfterSeconds),
          },
        },
      );
    }

    const body = await parseJsonBody(request);
    if (!body.ok) {
      return NextResponse.json(
        { error: body.error },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const parsed = orderLookupInputSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            'Data pencarian pesanan tidak valid.',
          issues: parsed.error.issues,
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const order = await lookupOrderByToken(parsed.data, {
      remoteIp: clientIp,
      skipRateLimit: true,
    });
    return NextResponse.json(order, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err instanceof OrderStateError) {
      const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
      if (err.retryAfterSeconds) {
        headers['Retry-After'] = String(err.retryAfterSeconds);
      }
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode, headers },
      );
    }
    console.error('POST /api/orders/lookup failed', err);
    return NextResponse.json(
      { error: 'Gagal memuat detail pesanan.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
