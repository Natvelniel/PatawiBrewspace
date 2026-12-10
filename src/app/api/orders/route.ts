import { NextResponse } from 'next/server';
import { getRateLimiter } from '@/lib/adapters/ratelimit';
import { assertRuntimeConfig } from '@/lib/config/env';
import { CheckoutError, placeOrderAtomic } from '@/lib/services/checkout';
import {
  getClientIp,
  parseJsonBody,
  resolveOptionalActor,
} from '@/lib/services/request-context';
import { checkoutInputSchema } from '@/lib/validators/checkout';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const clientIp = getClientIp(request);
    const rl = await getRateLimiter().check({
      key: `orders:${clientIp}`,
      limit: 20,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Terlalu banyak permintaan. Silakan coba lagi sebentar.' },
        {
          status: 429,
          headers: { 'Retry-After': String(rl.retryAfterSeconds) },
        },
      );
    }

    const idempotencyKey = request.headers.get('idempotency-key')?.trim() ?? '';
    if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
      return NextResponse.json(
        { error: 'Header Idempotency-Key wajib diisi (8-128 karakter).' },
        { status: 400 },
      );
    }

    const body = await parseJsonBody(request);
    if (!body.ok) {
      return NextResponse.json({ error: body.error }, { status: 400 });
    }

    const parsed = checkoutInputSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? 'Data checkout tidak valid.',
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const actor = await resolveOptionalActor(request);
    const result = await placeOrderAtomic(parsed.data, actor, {
      idempotencyKey,
      remoteIp: clientIp,
      skipRateLimit: true,
    });

    return NextResponse.json(result, {
      status: result.replayed ? 200 : 201,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err instanceof CheckoutError) {
      const headers = err.retryAfterSeconds
        ? { 'Retry-After': String(err.retryAfterSeconds) }
        : undefined;
      return NextResponse.json(
        {
          error: err.message,
          ...(err.orderId ? { orderId: err.orderId } : {}),
          ...(err.token ? { token: err.token } : {}),
        },
        { status: err.statusCode, headers },
      );
    }
    console.error('POST /api/orders failed', err);
    return NextResponse.json(
      { error: 'Gagal memproses pesanan.' },
      { status: 500 },
    );
  }
}
