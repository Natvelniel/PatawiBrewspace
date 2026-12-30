import { NextResponse } from 'next/server';
import { getRateLimiter } from '@/lib/adapters/ratelimit';
import { assertRuntimeConfig } from '@/lib/config/env';
import {
  getClientIp,
  parseJsonBody,
} from '@/lib/services/request-context';
import {
  calculateShippingQuote,
  ShippingError,
} from '@/lib/services/shipping';
import { shippingQuoteInputSchema } from '@/lib/validators/checkout';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const clientIp = getClientIp(request);
    const rl = await getRateLimiter().check({
      key: `quote:${clientIp}`,
      limit: 60,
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

    const parsed = shippingQuoteInputSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? 'Input ongkos kirim tidak valid.',
          issues: parsed.error.issues,
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const quote = await calculateShippingQuote(parsed.data);
    return NextResponse.json(quote, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err instanceof ShippingError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('POST /api/shipping/quote failed', err);
    return NextResponse.json(
      { error: 'Gagal menghitung estimasi ongkos kirim.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
