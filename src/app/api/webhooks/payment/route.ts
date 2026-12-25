import { NextResponse } from 'next/server';
import { assertRuntimeConfig } from '@/lib/config/env';
import {
  OrderStateError,
  processPaymentWebhook,
} from '@/lib/services/order-state';
import {
  enforceRateLimit,
  parseJsonBody,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'webhook-payment',
      limit: 300,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const body = await parseJsonBody(request);
    if (!body.ok) {
      return NextResponse.json(
        { error: body.error },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const result = await processPaymentWebhook(body.data, {
      headers: request.headers,
    });
    return NextResponse.json(
      {
        duplicate: result.duplicate,
        updated: result.updated,
        eventId: result.eventId,
        orderId: result.order?.id ?? null,
        status: result.order?.status ?? null,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (err) {
    if (err instanceof OrderStateError) {
      return NextResponse.json(
        { error: err.message },
        {
          status: err.statusCode,
          headers: { 'Cache-Control': 'no-store' },
        },
      );
    }
    console.error('POST /api/webhooks/payment failed', err);
    return NextResponse.json(
      { error: 'Gagal memproses webhook pembayaran.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
