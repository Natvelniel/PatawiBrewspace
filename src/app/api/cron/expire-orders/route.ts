import { NextResponse } from 'next/server';
import { assertRuntimeConfig, getServerEnv } from '@/lib/config/env';
import {
  expireTimedOutOrders,
  OrderStateError,
  verifyCronSecret,
} from '@/lib/services/order-state';

export const dynamic = 'force-dynamic';

async function handleExpireOrders(request: Request) {
  assertRuntimeConfig();

  try {
    const env = getServerEnv();
    if (!verifyCronSecret(request.headers, env.CRON_SECRET)) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const result = await expireTimedOutOrders({ env });
    return NextResponse.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err instanceof OrderStateError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error(`${request.method} /api/cron/expire-orders failed`, err);
    return NextResponse.json(
      { error: 'Gagal menjalankan pembersihan pesanan kedaluwarsa.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

// Vercel Cron invokes GET with Authorization: Bearer <CRON_SECRET>; VPS/pg_cron may invoke POST.
export async function GET(request: Request) {
  return handleExpireOrders(request);
}

export async function POST(request: Request) {
  return handleExpireOrders(request);
}
