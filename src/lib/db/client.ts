import postgres from 'postgres';
import { assertRuntimeConfig, getServerEnv } from '@/lib/config/env';

const globalForDb = globalThis as typeof globalThis & {
  __patawiSql?: postgres.Sql;
};

export function getSql(): postgres.Sql {
  // Enforce full runtime env validation on DB access while keeping build-time module imports safe.
  assertRuntimeConfig();

  if (!globalForDb.__patawiSql) {
    const env = getServerEnv();
    // Disable prepared statements and cap pool size for Supabase Transaction Pooler (port 6543).
    globalForDb.__patawiSql = postgres(env.DATABASE_URL, {
      prepare: false,
      max: 2,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }

  return globalForDb.__patawiSql;
}
