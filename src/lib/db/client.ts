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
    // Disable prepared statements and pipelining for Supabase Supavisor Transaction Pooler (port 6543).
    const poolOptions: postgres.Options<Record<string, postgres.PostgresType>> & {
      max_pipeline: number;
    } = {
      prepare: false,
      max: 2,
      max_pipeline: 0,
      idle_timeout: 20,
      connect_timeout: 10,
    };
    globalForDb.__patawiSql = postgres(env.DATABASE_URL, poolOptions);
  }

  return globalForDb.__patawiSql;
}
