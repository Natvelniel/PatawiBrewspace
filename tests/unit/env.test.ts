import { afterEach, describe, expect, it } from 'vitest';
import { register } from '@/instrumentation';
import {
  assertRuntimeConfig,
  getServerEnv,
  validateEnvConfig,
} from '@/lib/config/env';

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

const VALID_PRODUCTION_ENV = {
  APP_ENV: 'production',
  APP_BASE_URL: 'https://patawi.id',
  NEXT_PUBLIC_SUPABASE_URL: 'https://proj.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
  DATABASE_URL: 'postgresql://user:pass@host:6543/postgres',
  PAYMENT_DRIVER: 'midtrans',
  WHATSAPP_DRIVER: 'fonnte',
  RATE_LIMIT_DRIVER: 'upstash',
  TURNSTILE_ENABLED: 'true',
  CRON_SECRET: 'a'.repeat(64),
};

describe('validateEnvConfig', () => {
  it('rejects simulator payment driver when APP_ENV is production', () => {
    expect(() =>
      validateEnvConfig({
        ...VALID_PRODUCTION_ENV,
        PAYMENT_DRIVER: 'simulator',
      }),
    ).toThrow(/PAYMENT_DRIVER=simulator/);
  });

  it('rejects memory rate limit and disabled turnstile in production', () => {
    expect(() =>
      validateEnvConfig({
        ...VALID_PRODUCTION_ENV,
        RATE_LIMIT_DRIVER: 'memory',
        TURNSTILE_ENABLED: 'false',
      }),
    ).toThrow(/RATE_LIMIT_DRIVER|TURNSTILE_ENABLED/);
  });

  it('rejects mock_preview whatsapp driver in production', () => {
    expect(() =>
      validateEnvConfig({
        ...VALID_PRODUCTION_ENV,
        WHATSAPP_DRIVER: 'mock_preview',
      }),
    ).toThrow(/WHATSAPP_DRIVER=mock_preview/);
  });

  it('rejects short CRON_SECRET in production', () => {
    expect(() =>
      validateEnvConfig({
        ...VALID_PRODUCTION_ENV,
        CRON_SECRET: 'too-short',
      }),
    ).toThrow(/CRON_SECRET/);
  });

  it('accepts valid staging configuration with staging drivers', () => {
    const parsed = validateEnvConfig(VALID_STAGING_ENV);
    expect(parsed.APP_ENV).toBe('staging');
    expect(parsed.PAYMENT_DRIVER).toBe('simulator');
    expect(parsed.WHATSAPP_DRIVER).toBe('mock_preview');
    expect(parsed.RATE_LIMIT_DRIVER).toBe('memory');
    expect(parsed.TURNSTILE_ENABLED).toBe(false);
  });

  it('accepts valid production configuration with production drivers', () => {
    const parsed = validateEnvConfig(VALID_PRODUCTION_ENV);
    expect(parsed.APP_ENV).toBe('production');
    expect(parsed.PAYMENT_DRIVER).toBe('midtrans');
    expect(parsed.WHATSAPP_DRIVER).toBe('fonnte');
    expect(parsed.RATE_LIMIT_DRIVER).toBe('upstash');
    expect(parsed.TURNSTILE_ENABLED).toBe(true);
  });
});

describe('getServerEnv and assertRuntimeConfig', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('caches parsed process env across getServerEnv calls and asserts runtime config', () => {
    Object.assign(process.env, VALID_STAGING_ENV);
    const first = getServerEnv();
    const second = getServerEnv();
    expect(first).toBe(second);
    expect(() => assertRuntimeConfig()).not.toThrow();
  });

  it('fails fast in assertRuntimeConfig when production env uses simulator', () => {
    Object.assign(process.env, {
      ...VALID_PRODUCTION_ENV,
      PAYMENT_DRIVER: 'simulator',
    });
    expect(() => assertRuntimeConfig()).toThrow(/PAYMENT_DRIVER=simulator/);
  });

  it('keeps getServerEnv safe during next build phase when secrets are absent', () => {
    process.env = {
      NODE_ENV: 'production',
      NEXT_PHASE: 'phase-production-build',
    };
    const buildEnv = getServerEnv();
    expect(buildEnv.APP_ENV).toBe('staging');
  });
});

describe('instrumentation register', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('asserts runtime config on nodejs startup and fails fast on unsafe production env', async () => {
    Object.assign(process.env, {
      ...VALID_PRODUCTION_ENV,
      NEXT_RUNTIME: 'nodejs',
      PAYMENT_DRIVER: 'simulator',
    });
    await expect(register()).rejects.toThrow(/PAYMENT_DRIVER=simulator/);
  });

  it('succeeds on nodejs startup with valid staging env and skips edge runtime', async () => {
    Object.assign(process.env, {
      ...VALID_STAGING_ENV,
      NEXT_RUNTIME: 'nodejs',
    });
    await expect(register()).resolves.toBeUndefined();

    Object.assign(process.env, {
      ...VALID_PRODUCTION_ENV,
      NEXT_RUNTIME: 'edge',
      PAYMENT_DRIVER: 'simulator',
    });
    await expect(register()).resolves.toBeUndefined();
  });
});
