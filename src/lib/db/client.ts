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
    const client = postgres(env.DATABASE_URL, poolOptions);

    // Work around postgres.js UNSAFE_TRANSACTION when max_pipeline is 0 (connection.js skips onexecute).
    // Reserving a pooler slot lets BEGIN/COMMIT/ROLLBACK execute safely with max_pipeline: 0.
    if (typeof client.reserve === 'function') {
      client.begin = (async (
        optionsOrFn: string | ((tx: postgres.TransactionSql) => unknown),
        maybeFn?: (tx: postgres.TransactionSql) => unknown,
      ) => {
        const fn = typeof optionsOrFn === 'function' ? optionsOrFn : maybeFn;
        if (typeof fn !== 'function') {
          throw new TypeError('sql.begin requires a transaction callback');
        }
        const safeOptions =
          typeof optionsOrFn === 'string'
            ? optionsOrFn.replace(/[^a-z ]/gi, '').trim()
            : '';
        const beginSql = safeOptions ? `BEGIN ${safeOptions}` : 'BEGIN';

        const reserved = await client.reserve();
        try {
          await reserved.unsafe(beginSql);
          try {
            const raw = await fn(reserved as unknown as postgres.TransactionSql);
            const result = Array.isArray(raw) ? await Promise.all(raw) : raw;
            await reserved.unsafe('COMMIT');
            return result;
          } catch (err) {
            try {
              await reserved.unsafe('ROLLBACK');
            } catch {
              // Preserve the original transaction error if rollback itself fails.
            }
            throw err;
          }
        } finally {
          reserved.release();
        }
      }) as postgres.Sql['begin'];
    }

    globalForDb.__patawiSql = client;
  }

  return globalForDb.__patawiSql;
}
