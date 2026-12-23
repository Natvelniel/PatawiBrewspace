import { NextResponse } from 'next/server';
import { getRateLimiter } from '@/lib/adapters/ratelimit';
import { assertRuntimeConfig, getServerEnv } from '@/lib/config/env';
import {
  OrderStateError,
  simulatePaymentAction,
  simulatePaymentInputSchema,
} from '@/lib/services/order-state';
import {
  getClientIp,
  parseJsonBody,
  resolveOptionalActor,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const env = getServerEnv();
    if (env.APP_ENV === 'production' || env.PAYMENT_DRIVER !== 'simulator') {
      return NextResponse.json(
        { error: 'Not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const clientIp = getClientIp(request);
    const rl = await getRateLimiter().check({
      key: `sim-pay:${clientIp}`,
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

    const parsed = simulatePaymentInputSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? 'Input simulasi tidak valid.',
          issues: parsed.error.issues,
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const actor = await resolveOptionalActor(request);
    const result = await simulatePaymentAction(parsed.data, actor, {
      remoteIp: clientIp,
      skipRateLimit: true,
      env,
    });

    return NextResponse.json(result, {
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
    console.error('POST /api/dev/simulate-payment failed', err);
    return NextResponse.json(
      { error: 'Gagal memproses simulasi pembayaran.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
