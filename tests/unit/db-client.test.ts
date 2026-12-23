import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { postgresMock, mockSqlInstance } = vi.hoisted(() => {
  const instance = Object.assign(
    vi.fn(async () => [{ '?column?': 1 }]),
    { end: vi.fn() },
  );
  return {
    postgresMock: vi.fn(() => instance),
    mockSqlInstance: instance,
  };
});

vi.mock('postgres', () => ({
  default: postgresMock,
}));

import { getSql } from '@/lib/db/client';

const VALID_STAGING_ENV = {
  APP_ENV: 'staging',
  APP_BASE_URL: 'https://patawi-beta.vercel.app',
  NEXT_PUBLIC_SUPABASE_URL: 'https://proj.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
  DATABASE_URL: 'postgresql://postgres.proj:secret@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres',
  PAYMENT_DRIVER: 'simulator',
  WHATSAPP_DRIVER: 'mock_preview',
  RATE_LIMIT_DRIVER: 'memory',
  TURNSTILE_ENABLED: 'false',
  CRON_SECRET: 'staging-cron-secret-value',
};

describe('getSql', () => {
  const originalEnv = { ...process.env };
  const globalStore = globalThis as typeof globalThis & { __patawiSql?: unknown };

  beforeEach(() => {
    postgresMock.mockClear();
    delete globalStore.__patawiSql;
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    delete globalStore.__patawiSql;
    process.env = { ...originalEnv };
  });

  it('throws on getSql when runtime env is invalid or missing', () => {
    process.env = { NODE_ENV: 'production', NEXT_PHASE: 'phase-production-build' };
    expect(() => getSql()).toThrow(/Invalid environment configuration/);
    expect(postgresMock).not.toHaveBeenCalled();
  });

  it('creates a globalThis singleton with port-6543 pooler options', () => {
    Object.assign(process.env, VALID_STAGING_ENV);

    const first = getSql();
    const second = getSql();

    expect(first).toBe(mockSqlInstance);
    expect(second).toBe(first);
    expect(globalStore.__patawiSql).toBe(first);
    expect(postgresMock).toHaveBeenCalledTimes(1);
    expect(postgresMock).toHaveBeenCalledWith(VALID_STAGING_ENV.DATABASE_URL, {
      prepare: false,
      max: 2,
      max_pipeline: 0,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  });

  it('wraps sql.begin via sql.reserve() to run BEGIN, COMMIT, and release on success', async () => {
    Object.assign(process.env, VALID_STAGING_ENV);
    const unsafe = vi.fn(async (_query: string) => []);
    const release = vi.fn();
    const reservedConn = Object.assign(
      vi.fn(async () => [{ ok: true }]),
      { unsafe, release },
    );
    (mockSqlInstance as typeof mockSqlInstance & { reserve?: ReturnType<typeof vi.fn> }).reserve = vi.fn(
      async () => reservedConn,
    );

    const sql = getSql();
    const out = await sql.begin(async (tx) => {
      expect(tx).toBe(reservedConn);
      return 'tx-ok';
    });

    expect(out).toBe('tx-ok');
    expect(unsafe.mock.calls.map((c) => c[0])).toEqual(['BEGIN', 'COMMIT']);
    expect(release).toHaveBeenCalledTimes(1);
    delete (mockSqlInstance as typeof mockSqlInstance & { reserve?: unknown }).reserve;
  });

  it('rolls back and releases reserved connection when sql.begin callback throws', async () => {
    Object.assign(process.env, VALID_STAGING_ENV);
    const unsafe = vi.fn(async (_query: string) => []);
    const release = vi.fn();
    const reservedConn = Object.assign(vi.fn(), { unsafe, release });
    (mockSqlInstance as typeof mockSqlInstance & { reserve?: ReturnType<typeof vi.fn> }).reserve = vi.fn(
      async () => reservedConn,
    );

    const sql = getSql();
    await expect(
      sql.begin('read write', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(unsafe.mock.calls.map((c) => c[0])).toEqual(['BEGIN read write', 'ROLLBACK']);
    expect(release).toHaveBeenCalledTimes(1);
    delete (mockSqlInstance as typeof mockSqlInstance & { reserve?: unknown }).reserve;
  });
});
