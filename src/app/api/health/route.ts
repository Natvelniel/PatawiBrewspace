import { assertRuntimeConfig } from '@/lib/config/env';
import { getSql } from '@/lib/db/client';
import { checkDatabaseHealth } from '@/lib/db/health';

export const dynamic = 'force-dynamic';

export async function GET() {
  assertRuntimeConfig();
  const sql = getSql();
  return checkDatabaseHealth(() => sql`SELECT 1`);
}
