import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db/client';

export async function checkDatabaseHealth(
  probe: () => Promise<unknown> = () => getSql()`SELECT 1`,
): Promise<NextResponse> {
  try {
    await probe();
    return NextResponse.json({ status: 'ok', db: 'connected' }, { status: 200 });
  } catch {
    return NextResponse.json(
      { status: 'degraded', db: 'unreachable' },
      { status: 503 },
    );
  }
}
