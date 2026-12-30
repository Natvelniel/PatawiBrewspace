import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db/client';

export async function checkDatabaseHealth(
  probe?: () => Promise<unknown>,
): Promise<NextResponse> {
  // Resolve the DB client outside try/catch so runtime config errors fail fast instead of masquerading as 503.
  const runProbe =
    probe ??
    (() => {
      const sql = getSql();
      return () => sql`SELECT 1`;
    })();

  try {
    await runProbe();
    return NextResponse.json(
      { status: 'ok', db: 'connected' },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { status: 'degraded', db: 'unreachable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
