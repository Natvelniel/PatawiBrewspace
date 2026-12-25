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
  MIDTRANS_SERVER_KEY: 'Mid-server-prod-key',
  MIDTRANS_IS_PRODUCTION: 'true',
  WHATSAPP_DRIVER: 'fonnte',
  WHATSAPP_API_TOKEN: 'fonnte-prod-token',
  WABLAS_BASE_URL: 'https://solo.wablas.com',
  RATE_LIMIT_DRIVER: 'upstash',
  UPSTASH_REDIS_REST_URL: 'https://upstash.example.com',
  UPSTASH_REDIS_REST_TOKEN: 'upstash-token',
  TURNSTILE_ENABLED: 'true',
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'turnstile-site-key',
  TURNSTILE_SECRET_KEY: 'turnstile-secret-key',
  CRON_SECRET: 'a'.repeat(64),
  RESEND_API_KEY: 're_test_key',
  INVOICE_FROM_EMAIL: 'noreply@patawicoffee.id',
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
    expect(parsed.RESEND_API_KEY).toBe('re_test_key');
    expect(parsed.INVOICE_FROM_EMAIL).toBe('noreply@patawicoffee.id');
  });

  it('rejects xendit and missing WHATSAPP_API_TOKEN in production', () => {
    expect(() =>
      validateEnvConfig({
        ...VALID_PRODUCTION_ENV,
        PAYMENT_DRIVER: 'xendit',
      }),
    ).toThrow(/PAYMENT_DRIVER=xendit/);

    expect(() =>
      validateEnvConfig({
        ...VALID_PRODUCTION_ENV,
        WHATSAPP_DRIVER: 'wablas',
        WHATSAPP_API_TOKEN: '',
      }),
    ).toThrow(/WHATSAPP_API_TOKEN/);
  });

  it('rejects midtrans_sandbox and missing required secrets in production', () => {
    expect(() =>
      validateEnvConfig({
        ...VALID_PRODUCTION_ENV,
        PAYMENT_DRIVER: 'midtrans_sandbox',
      }),
    ).toThrow(/midtrans_sandbox/);

    expect(() =>
      validateEnvConfig({
        ...VALID_PRODUCTION_ENV,
        MIDTRANS_IS_PRODUCTION: 'false',
        MIDTRANS_SERVER_KEY: '',
        UPSTASH_REDIS_REST_TOKEN: '',
        TURNSTILE_SECRET_KEY: '',
      }),
    ).toThrow(/MIDTRANS_IS_PRODUCTION|MIDTRANS_SERVER_KEY|UPSTASH_REDIS_REST_TOKEN|TURNSTILE_SECRET_KEY/);
  });

  it('rejects missing APP_ENV when NODE_ENV=production and rejects staging on VERCEL_ENV=production, while allowing explicit staging on next start', () => {
    const withoutAppEnv = { ...VALID_STAGING_ENV } as Record<string, string | undefined>;
    delete withoutAppEnv.APP_ENV;
    expect(() =>
      validateEnvConfig({
        ...withoutAppEnv,
        NODE_ENV: 'production',
      }),
    ).toThrow(/APP_ENV must be explicitly set/);

    expect(() =>
      validateEnvConfig({
        ...VALID_STAGING_ENV,
        NODE_ENV: 'production',
        VERCEL_ENV: 'production',
      }),
    ).toThrow(/APP_ENV must be "production" when VERCEL_ENV=production/);

    const explicitStaging = validateEnvConfig({
      ...VALID_STAGING_ENV,
      NODE_ENV: 'production',
      VERCEL_ENV: 'preview',
    });
    expect(explicitStaging.APP_ENV).toBe('staging');
    expect(explicitStaging.PAYMENT_DRIVER).toBe('simulator');
  });

  it('enforces RESEND_API_KEY and valid INVOICE_FROM_EMAIL when INVOICE_EMAIL_ENABLED=true in production', () => {
    expect(() =>
      validateEnvConfig({
        ...VALID_PRODUCTION_ENV,
        INVOICE_EMAIL_ENABLED: 'true',
        RESEND_API_KEY: '',
        INVOICE_FROM_EMAIL: 'not-an-email',
      }),
    ).toThrow(/RESEND_API_KEY|INVOICE_FROM_EMAIL/);

    const valid = validateEnvConfig({
      ...VALID_PRODUCTION_ENV,
      INVOICE_EMAIL_ENABLED: 'true',
    });
    expect(valid.INVOICE_EMAIL_ENABLED).toBe(true);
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
