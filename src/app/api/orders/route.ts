import { getRateLimiter } from '@/lib/adapters/ratelimit';
import { assertRuntimeConfig } from '@/lib/config/env';
import { CheckoutError, placeOrderAtomic } from '@/lib/services/checkout';
import {
  getClientIp,
  jsonNoStore,
  parseJsonBody,
  resolveOptionalActor,
} from '@/lib/services/request-context';
import { checkoutInputSchema } from '@/lib/validators/checkout';
import { NextResponse } from 'next/server';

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
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(rl.retryAfterSeconds),
          },
        },
      );
    }

    const idempotencyKey = request.headers.get('idempotency-key')?.trim() ?? '';
    if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
      return jsonNoStore(
        { error: 'Header Idempotency-Key wajib diisi (8-128 karakter).' },
        400,
      );
    }

    const body = await parseJsonBody(request);
    if (!body.ok) {
      return jsonNoStore({ error: body.error }, 400);
    }

    const parsed = checkoutInputSchema.safeParse(body.data);
    if (!parsed.success) {
      return jsonNoStore(
        {
          error: parsed.error.issues[0]?.message ?? 'Data checkout tidak valid.',
          issues: parsed.error.issues,
        },
        400,
      );
    }

    const actor = await resolveOptionalActor(request);
    const result = await placeOrderAtomic(parsed.data, actor, {
      idempotencyKey,
      remoteIp: clientIp,
      skipRateLimit: true,
    });

    return jsonNoStore(result, result.replayed ? 200 : 201);
  } catch (err) {
    if (err instanceof CheckoutError) {
      const headers: Record<string, string> = {
        'Cache-Control': 'no-store',
        ...(err.retryAfterSeconds
          ? { 'Retry-After': String(err.retryAfterSeconds) }
          : {}),
      };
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
    return jsonNoStore({ error: 'Gagal memproses pesanan.' }, 500);
  }
}
