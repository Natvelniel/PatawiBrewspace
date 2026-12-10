import { getSql } from '@/lib/db/client';
import { checkDatabaseHealth } from '@/lib/db/health';

export const dynamic = 'force-dynamic';

export async function GET() {
  return checkDatabaseHealth(() => getSql()`SELECT 1`);
}
