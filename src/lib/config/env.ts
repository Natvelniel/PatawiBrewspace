import { z } from 'zod';

const rawEnvSchema = z.object({
  APP_ENV: z.enum(['development', 'test', 'staging', 'production']).default('staging'),
  APP_BASE_URL: z.string().url('APP_BASE_URL must be a valid URL'),
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url('NEXT_PUBLIC_SUPABASE_URL must be a valid URL'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .min(1, 'NEXT_PUBLIC_SUPABASE_ANON_KEY is required'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  PAYMENT_DRIVER: z
    .enum(['simulator', 'midtrans', 'midtrans_sandbox', 'xendit'])
    .default('simulator'),
  MIDTRANS_SERVER_KEY: z.string().optional().default(''),
  NEXT_PUBLIC_MIDTRANS_CLIENT_KEY: z.string().optional().default(''),
  MIDTRANS_IS_PRODUCTION: z.enum(['true', 'false']).optional().default('false'),
  WHATSAPP_DRIVER: z
    .enum(['mock_preview', 'fonnte', 'wablas'])
    .default('mock_preview'),
  WHATSAPP_API_TOKEN: z.string().optional().default(''),
  WABLAS_BASE_URL: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z
      .string()
      .url('WABLAS_BASE_URL must be a valid URL')
      .optional()
      .default('https://pati.wablas.com'),
  ),
  STORE_PKP_ENABLED: z.enum(['true', 'false']).optional().default('false'),
  STORE_PPN_RATE: z.string().optional().default('0.11'),
  RATE_LIMIT_DRIVER: z.enum(['memory', 'upstash']).default('memory'),
  UPSTASH_REDIS_REST_URL: z.string().optional().default(''),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional().default(''),
  TURNSTILE_ENABLED: z.enum(['true', 'false']).default('false'),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().optional().default(''),
  TURNSTILE_SECRET_KEY: z.string().optional().default(''),
  CRON_SECRET: z.string().optional().default(''),
  ALLOW_MOCK_WHATSAPP: z.enum(['true', 'false']).optional().default('false'),
  RESEND_API_KEY: z.string().optional().default(''),
  INVOICE_FROM_EMAIL: z.string().optional().default(''),
  INVOICE_EMAIL_ENABLED: z.enum(['true', 'false']).optional().default('false'),
});

export type AppEnv = z.infer<typeof rawEnvSchema>['APP_ENV'];
export type PaymentDriver = z.infer<typeof rawEnvSchema>['PAYMENT_DRIVER'];
export type WhatsAppDriver = z.infer<typeof rawEnvSchema>['WHATSAPP_DRIVER'];
export type RateLimitDriver = z.infer<typeof rawEnvSchema>['RATE_LIMIT_DRIVER'];

export interface ServerEnv {
  APP_ENV: AppEnv;
  APP_BASE_URL: string;
  NEXT_PUBLIC_SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY: string;
  DATABASE_URL: string;
  PAYMENT_DRIVER: PaymentDriver;
  MIDTRANS_SERVER_KEY: string;
  NEXT_PUBLIC_MIDTRANS_CLIENT_KEY: string;
  MIDTRANS_IS_PRODUCTION: boolean;
  WHATSAPP_DRIVER: WhatsAppDriver;
  WHATSAPP_API_TOKEN: string;
  WABLAS_BASE_URL?: string;
  STORE_PKP_ENABLED?: boolean;
  STORE_PPN_RATE?: number;
  RATE_LIMIT_DRIVER: RateLimitDriver;
  UPSTASH_REDIS_REST_URL: string;
  UPSTASH_REDIS_REST_TOKEN: string;
  TURNSTILE_ENABLED: boolean;
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: string;
  TURNSTILE_SECRET_KEY: string;
  CRON_SECRET: string;
  RESEND_API_KEY?: string;
  INVOICE_FROM_EMAIL?: string;
  INVOICE_EMAIL_ENABLED?: boolean;
}

const ENV_CACHE_KEYS = [
  'APP_ENV',
  'APP_BASE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'DATABASE_URL',
  'PAYMENT_DRIVER',
  'MIDTRANS_SERVER_KEY',
  'NEXT_PUBLIC_MIDTRANS_CLIENT_KEY',
  'MIDTRANS_IS_PRODUCTION',
  'WHATSAPP_DRIVER',
  'WHATSAPP_API_TOKEN',
  'WABLAS_BASE_URL',
  'STORE_PKP_ENABLED',
  'STORE_PPN_RATE',
  'RATE_LIMIT_DRIVER',
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'TURNSTILE_ENABLED',
  'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
  'TURNSTILE_SECRET_KEY',
  'CRON_SECRET',
  'ALLOW_MOCK_WHATSAPP',
  'RESEND_API_KEY',
  'INVOICE_FROM_EMAIL',
  'INVOICE_EMAIL_ENABLED',
  'NODE_ENV',
  'VERCEL_ENV',
  'NEXT_PHASE',
] as const;

let cachedFingerprint: string | null = null;
let cachedServerEnv: ServerEnv | null = null;

function buildEnvFingerprint(raw: NodeJS.ProcessEnv): string {
  return ENV_CACHE_KEYS.map((key) => `${key}=${raw[key] ?? ''}`).join('\n');
}

export function validateEnvConfig(
  raw: Record<string, string | undefined>,
): ServerEnv {
  const result = rawEnvSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const parsed = result.data;
  const turnstileEnabled = parsed.TURNSTILE_ENABLED === 'true';
  const invoiceEmailEnabled = parsed.INVOICE_EMAIL_ENABLED === 'true';
  const runtimeNodeEnv = raw.NODE_ENV ?? process.env.NODE_ENV;
  const vercelEnv = raw.VERCEL_ENV ?? process.env.VERCEL_ENV;
  const isBuildPhase = raw.NEXT_PHASE === 'phase-production-build';
  const rawAppEnv = raw.APP_ENV?.trim() ?? '';

  // Fail-closed: production runtime must never silently default to staging when APP_ENV is unset.
  // Explicit APP_ENV=staging remains allowed for `next start` / staging previews, except on Vercel Production.
  if (runtimeNodeEnv === 'production' && !isBuildPhase) {
    if (!rawAppEnv) {
      throw new Error(
        'Unsafe production configuration:\n- APP_ENV must be explicitly set ("production" or "staging") when NODE_ENV=production',
      );
    }
    if (vercelEnv === 'production' && rawAppEnv !== 'production') {
      throw new Error(
        `Unsafe production configuration:\n- APP_ENV must be "production" when VERCEL_ENV=production (received: ${rawAppEnv})`,
      );
    }
  }

  // Fail-closed guard: production must never run staging simulators, memory limiters, or unverified bots.
  if (parsed.APP_ENV === 'production') {
    const violations: string[] = [];

    if (parsed.PAYMENT_DRIVER === 'simulator') {
      violations.push('PAYMENT_DRIVER=simulator is forbidden in production');
    }
    if (parsed.PAYMENT_DRIVER === 'midtrans_sandbox') {
      violations.push(
        'PAYMENT_DRIVER=midtrans_sandbox is forbidden in production',
      );
    }
    if (parsed.PAYMENT_DRIVER === 'xendit') {
      violations.push(
        'PAYMENT_DRIVER=xendit is not implemented for production yet (use midtrans)',
      );
    }
    if (parsed.PAYMENT_DRIVER === 'midtrans') {
      if (parsed.MIDTRANS_IS_PRODUCTION !== 'true') {
        violations.push(
          'MIDTRANS_IS_PRODUCTION must be "true" when PAYMENT_DRIVER=midtrans in production',
        );
      }
      if (!parsed.MIDTRANS_SERVER_KEY.trim()) {
        violations.push(
          'MIDTRANS_SERVER_KEY is required when PAYMENT_DRIVER=midtrans in production',
        );
      }
    }
    if (parsed.RATE_LIMIT_DRIVER === 'memory') {
      violations.push('RATE_LIMIT_DRIVER=memory is forbidden in production');
    } else if (
      !parsed.UPSTASH_REDIS_REST_URL.trim() ||
      !parsed.UPSTASH_REDIS_REST_TOKEN.trim()
    ) {
      violations.push(
        'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required when RATE_LIMIT_DRIVER=upstash in production',
      );
    }
    if (!turnstileEnabled) {
      violations.push('TURNSTILE_ENABLED must be "true" in production');
    } else if (
      !parsed.TURNSTILE_SECRET_KEY.trim() ||
      !parsed.NEXT_PUBLIC_TURNSTILE_SITE_KEY.trim()
    ) {
      violations.push(
        'TURNSTILE_SECRET_KEY and NEXT_PUBLIC_TURNSTILE_SITE_KEY are required when TURNSTILE_ENABLED=true in production',
      );
    }
    if (
      parsed.WHATSAPP_DRIVER === 'mock_preview' &&
      parsed.ALLOW_MOCK_WHATSAPP !== 'true'
    ) {
      violations.push(
        'WHATSAPP_DRIVER=mock_preview is forbidden in production (use fonnte or wablas)',
      );
    }
    if (
      (parsed.WHATSAPP_DRIVER === 'fonnte' ||
        parsed.WHATSAPP_DRIVER === 'wablas') &&
      !parsed.WHATSAPP_API_TOKEN.trim()
    ) {
      violations.push(
        `WHATSAPP_API_TOKEN is required when WHATSAPP_DRIVER=${parsed.WHATSAPP_DRIVER} in production`,
      );
    }
    if (parsed.CRON_SECRET.length < 32) {
      violations.push('CRON_SECRET must be at least 32 characters in production');
    }
    if (invoiceEmailEnabled) {
      if (!parsed.RESEND_API_KEY.trim()) {
        violations.push(
          'RESEND_API_KEY is required when INVOICE_EMAIL_ENABLED=true in production',
        );
      }
      const fromEmail = parsed.INVOICE_FROM_EMAIL.trim();
      if (!fromEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) {
        violations.push(
          'Valid INVOICE_FROM_EMAIL is required when INVOICE_EMAIL_ENABLED=true in production',
        );
      }
    }

    if (violations.length > 0) {
      throw new Error(
        `Unsafe production configuration:\n- ${violations.join('\n- ')}`,
      );
    }
  }

  const parsedPpnRate = Number(parsed.STORE_PPN_RATE);
  const ppnRate =
    Number.isFinite(parsedPpnRate) && parsedPpnRate >= 0 && parsedPpnRate <= 1
      ? parsedPpnRate
      : 0.11;

  return {
    APP_ENV: parsed.APP_ENV,
    APP_BASE_URL: parsed.APP_BASE_URL,
    NEXT_PUBLIC_SUPABASE_URL: parsed.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: parsed.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    DATABASE_URL: parsed.DATABASE_URL,
    PAYMENT_DRIVER: parsed.PAYMENT_DRIVER,
    MIDTRANS_SERVER_KEY: parsed.MIDTRANS_SERVER_KEY,
    NEXT_PUBLIC_MIDTRANS_CLIENT_KEY: parsed.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY,
    MIDTRANS_IS_PRODUCTION: parsed.MIDTRANS_IS_PRODUCTION === 'true',
    WHATSAPP_DRIVER: parsed.WHATSAPP_DRIVER,
    WHATSAPP_API_TOKEN: parsed.WHATSAPP_API_TOKEN,
    WABLAS_BASE_URL: parsed.WABLAS_BASE_URL || 'https://pati.wablas.com',
    STORE_PKP_ENABLED: parsed.STORE_PKP_ENABLED === 'true',
    STORE_PPN_RATE: ppnRate,
    RATE_LIMIT_DRIVER: parsed.RATE_LIMIT_DRIVER,
    UPSTASH_REDIS_REST_URL: parsed.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: parsed.UPSTASH_REDIS_REST_TOKEN,
    TURNSTILE_ENABLED: turnstileEnabled,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: parsed.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    TURNSTILE_SECRET_KEY: parsed.TURNSTILE_SECRET_KEY,
    CRON_SECRET: parsed.CRON_SECRET,
    RESEND_API_KEY: parsed.RESEND_API_KEY,
    INVOICE_FROM_EMAIL: parsed.INVOICE_FROM_EMAIL,
    INVOICE_EMAIL_ENABLED: invoiceEmailEnabled,
  };
}

export function getServerEnv(): ServerEnv {
  const fingerprint = buildEnvFingerprint(process.env);
  if (cachedServerEnv && cachedFingerprint === fingerprint) {
    return cachedServerEnv;
  }

  // Allow `next build` static analysis when runtime secrets are not yet injected.
  const isBuildPhase = process.env.NEXT_PHASE === 'phase-production-build';
  const source: Record<string, string | undefined> = isBuildPhase
    ? {
        ...process.env,
        APP_ENV: process.env.APP_ENV || 'staging',
        APP_BASE_URL: process.env.APP_BASE_URL || 'http://localhost:3000',
        NEXT_PUBLIC_SUPABASE_URL:
          process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY:
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'build-placeholder-anon-key',
        DATABASE_URL:
          process.env.DATABASE_URL ||
          'postgresql://placeholder:placeholder@localhost:5432/postgres',
      }
    : process.env;

  const validated = validateEnvConfig(source);
  cachedFingerprint = fingerprint;
  cachedServerEnv = validated;
  return validated;
}

export function assertRuntimeConfig(): void {
  const fingerprint = buildEnvFingerprint(process.env);
  const validated = validateEnvConfig(process.env);
  cachedFingerprint = fingerprint;
  cachedServerEnv = validated;
}
