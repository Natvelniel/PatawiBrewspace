import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getSqlMock } = vi.hoisted(() => ({
  getSqlMock: vi.fn(),
}));

vi.mock('@/lib/db/client', () => ({
  getSql: getSqlMock,
}));

import { checkDatabaseHealth } from '@/lib/db/health';
import { dynamic, GET } from '@/app/api/health/route';

const VALID_STAGING_ENV = {
  APP_ENV: 'staging',
  APP_BASE_URL: 'https://patawi-beta.vercel.app',
  NEXT_PUBLIC_SUPABASE_URL: 'https://proj.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
  DATABASE_URL: 'postgresql://user:pass@host:6543/postgres',
  PAYMENT_DRIVER: 'simulator',
  WHATSAPP_DRIVER: 'mock_preview',
  RATE_LIMIT_DRIVER: 'memory',
  TURNSTILE_ENABLED: 'false',
  CRON_SECRET: 'staging-cron-secret-value',
};

describe('checkDatabaseHealth', () => {
  it('returns 200 ok when SELECT 1 succeeds', async () => {
    const res = await checkDatabaseHealth(async () => [{ '?column?': 1 }]);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      status: 'ok',
      db: 'connected',
    });
  });

  it('returns 503 degraded when DB query throws', async () => {
    const res = await checkDatabaseHealth(async () => {
      throw new Error('connection refused');
    });
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({
      status: 'degraded',
      db: 'unreachable',
    });
  });

  it('propagates config errors from getSql when called without a custom probe', async () => {
    getSqlMock.mockImplementationOnce(() => {
      throw new Error('Invalid environment configuration');
    });

    await expect(checkDatabaseHealth()).rejects.toThrow(
      /Invalid environment configuration/,
    );
  });
});

describe('GET /api/health', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    getSqlMock.mockReset();
    process.env = { ...originalEnv, ...VALID_STAGING_ENV };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('forces dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns 200 ok when SELECT 1 via getSql succeeds', async () => {
    const sqlTag = vi.fn<(...args: unknown[]) => Promise<unknown[]>>(async () => [
      { '?column?': 1 },
    ]);
    getSqlMock.mockReturnValue(sqlTag);

    const res = await GET();

    expect(getSqlMock).toHaveBeenCalledTimes(1);
    expect(sqlTag).toHaveBeenCalledTimes(1);
    expect(sqlTag.mock.calls[0]?.[0]).toEqual(['SELECT 1']);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      status: 'ok',
      db: 'connected',
    });
  });

  it('returns 503 degraded when SELECT 1 rejects', async () => {
    const sqlTag = vi.fn<(...args: unknown[]) => Promise<unknown[]>>(async () => {
      throw new Error('pool exhausted');
    });
    getSqlMock.mockReturnValue(sqlTag);

    const res = await GET();

    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({
      status: 'degraded',
      db: 'unreachable',
    });
  });

  it('throws on unsafe production config instead of returning 503', async () => {
    process.env = {
      ...originalEnv,
      ...VALID_STAGING_ENV,
      APP_ENV: 'production',
      PAYMENT_DRIVER: 'simulator',
      RATE_LIMIT_DRIVER: 'upstash',
      TURNSTILE_ENABLED: 'true',
      WHATSAPP_DRIVER: 'fonnte',
      CRON_SECRET: 'a'.repeat(64),
    };

    await expect(GET()).rejects.toThrow(/PAYMENT_DRIVER=simulator/);
    expect(getSqlMock).not.toHaveBeenCalled();
  });

  it('throws when getSql fails runtime config assertion before querying', async () => {
    getSqlMock.mockImplementation(() => {
      throw new Error('Invalid environment configuration');
    });

    await expect(GET()).rejects.toThrow(/Invalid environment configuration/);
  });
});
