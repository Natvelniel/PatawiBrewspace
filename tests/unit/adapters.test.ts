import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerEnv } from '@/lib/config/env';
import {
  getPaymentAdapter,
  signSimulatorWebhook,
  verifySimulatorWebhook,
} from '@/lib/adapters/payment';
import {
  formatOrderWhatsappMessage,
  getWhatsappAdapter,
} from '@/lib/adapters/whatsapp';
import {
  getRateLimiter,
  resetMemoryRateLimiter,
} from '@/lib/adapters/ratelimit';
import { verifyTurnstileToken } from '@/lib/adapters/turnstile';

const STAGING_ENV: ServerEnv = {
  APP_ENV: 'staging',
  APP_BASE_URL: 'https://patawi-beta.vercel.app',
  NEXT_PUBLIC_SUPABASE_URL: 'https://proj.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
  DATABASE_URL: 'postgresql://user:pass@host:6543/postgres',
  PAYMENT_DRIVER: 'simulator',
  MIDTRANS_SERVER_KEY: '',
  NEXT_PUBLIC_MIDTRANS_CLIENT_KEY: '',
  MIDTRANS_IS_PRODUCTION: false,
  WHATSAPP_DRIVER: 'mock_preview',
  WHATSAPP_API_TOKEN: '',
  RATE_LIMIT_DRIVER: 'memory',
  UPSTASH_REDIS_REST_URL: '',
  UPSTASH_REDIS_REST_TOKEN: '',
  TURNSTILE_ENABLED: false,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: '',
  TURNSTILE_SECRET_KEY: '',
  CRON_SECRET: 'staging-secret-key-for-hmac-tests-1234',
};

const PROD_ENV: ServerEnv = {
  ...STAGING_ENV,
  APP_ENV: 'production',
  APP_BASE_URL: 'https://patawi.id',
  PAYMENT_DRIVER: 'midtrans',
  MIDTRANS_SERVER_KEY: 'SB-Mid-server-test-key',
  WHATSAPP_DRIVER: 'fonnte',
  WHATSAPP_API_TOKEN: 'fonnte-token',
  RATE_LIMIT_DRIVER: 'upstash',
  UPSTASH_REDIS_REST_URL: 'https://upstash.example.com',
  UPSTASH_REDIS_REST_TOKEN: 'upstash-token',
  TURNSTILE_ENABLED: true,
  TURNSTILE_SECRET_KEY: 'turnstile-secret',
  CRON_SECRET: 'a'.repeat(64),
};

describe('payment adapter', () => {
  it('generates and verifies deterministic simulator HMAC-SHA256 signatures', () => {
    const payload = {
      eventId: 'evt-001',
      orderId: 'PTW-20261210-000001',
      status: 'paid' as const,
      amount: 150000,
    };

    const sig1 = signSimulatorWebhook(payload, STAGING_ENV.CRON_SECRET);
    const sig2 = signSimulatorWebhook(payload, STAGING_ENV.CRON_SECRET);
    expect(sig1).toBe(sig2);
    expect(sig1).toMatch(/^[a-f0-9]{64}$/);

    expect(
      verifySimulatorWebhook(
        { ...payload, signature: sig1 },
        STAGING_ENV.CRON_SECRET,
      ),
    ).toBe(true);
    expect(
      verifySimulatorWebhook(
        { ...payload, amount: 999999, signature: sig1 },
        STAGING_ENV.CRON_SECRET,
      ),
    ).toBe(false);
    expect(
      verifySimulatorWebhook(
        { ...payload, signature: 'invalid' },
        STAGING_ENV.CRON_SECRET,
      ),
    ).toBe(false);
  });

  it('forbids simulator payment adapter when APP_ENV is production', () => {
    expect(() =>
      getPaymentAdapter({
        ...PROD_ENV,
        PAYMENT_DRIVER: 'simulator',
      }),
    ).toThrow(/simulator.*production/i);
  });

  it('creates simulator payment URL and verifies webhook payload', async () => {
    const adapter = getPaymentAdapter(STAGING_ENV);
    const created = await adapter.createPayment({
      orderId: 'PTW-20261210-000001',
      amount: 150000,
      customerName: 'Budi',
      customerWa: '6281234567890',
      orderAccessToken: 'tok-abc',
    });

    expect(created.provider).toBe('simulator');
    expect(created.paymentUrl).toContain('/orders/PTW-20261210-000001?token=tok-abc');

    const signature = signSimulatorWebhook(
      {
        eventId: 'evt-sim-1',
        orderId: 'PTW-20261210-000001',
        status: 'paid',
        amount: 150000,
      },
      STAGING_ENV.CRON_SECRET,
    );

    const verified = adapter.verifyWebhook({
      eventId: 'evt-sim-1',
      orderId: 'PTW-20261210-000001',
      status: 'paid',
      amount: 150000,
      signature,
    });
    expect(verified.outcome).toBe('paid');
    expect(verified.eventId).toBe('evt-sim-1');
  });

  it('verifies Midtrans SHA-512 webhook signature and rejects tampered payload', () => {
    const adapter = getPaymentAdapter(PROD_ENV);
    const orderId = 'PTW-20261210-000002';
    const statusCode = '200';
    const grossAmount = '185000.00';
    const signatureKey = crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${PROD_ENV.MIDTRANS_SERVER_KEY}`)
      .digest('hex');

    const verified = adapter.verifyWebhook({
      transaction_id: 'tx-mid-1',
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      transaction_status: 'settlement',
      fraud_status: 'accept',
      signature_key: signatureKey,
    });
    expect(verified.outcome).toBe('paid');
    expect(verified.orderId).toBe(orderId);

    expect(() =>
      adapter.verifyWebhook({
        transaction_id: 'tx-mid-1',
        order_id: orderId,
        status_code: statusCode,
        gross_amount: '1000.00',
        transaction_status: 'settlement',
        signature_key: signatureKey,
      }),
    ).toThrow(/signature/i);

    const verifyStatus = (txStatus: string, fraudStatus?: string) =>
      adapter.verifyWebhook({
        transaction_id: `tx-${txStatus}-${fraudStatus ?? 'none'}`,
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        transaction_status: txStatus,
        fraud_status: fraudStatus,
        signature_key: signatureKey,
      });

    expect(verifyStatus('capture', 'challenge').outcome).toBe('challenged');
    expect(verifyStatus('capture', 'deny').outcome).toBe('failed');
    expect(verifyStatus('capture', 'accept').outcome).toBe('paid');
    expect(verifyStatus('partial_refund').outcome).toBe('partial_refunded');
    expect(verifyStatus('refund').outcome).toBe('refunded');
  });
});

describe('whatsapp adapter', () => {
  it('persists mock_preview messages via injectable logger callback', async () => {
    const saved: Array<Record<string, unknown>> = [];
    const wa = getWhatsappAdapter({
      env: STAGING_ENV,
      persistLog: async (entry) => {
        saved.push({ ...entry });
        return 'log-uuid-1';
      },
    });

    const res = await wa.send({
      to: '0812-3456-7890',
      orderId: 'PTW-20261210-000001',
      templateKey: 'order_paid',
      message: 'Pesanan Anda telah dibayar.',
    });

    expect(res.status).toBe('mock_preview');
    expect(res.logId).toBe('log-uuid-1');
    expect(saved).toHaveLength(1);
    expect(saved[0].recipient).toBe('6281234567890');
    expect(saved[0].driver).toBe('mock_preview');
    expect(saved[0].status).toBe('mock_preview');
  });

  it('calls Fonnte HTTP API when WHATSAPP_DRIVER is fonnte', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ status: true, id: ['f-1'] }), {
        status: 200,
      }),
    );
    const wa = getWhatsappAdapter({
      env: PROD_ENV,
      fetchFn: fetchMock as unknown as typeof fetch,
      persistLog: async () => 'log-uuid-2',
    });

    const res = await wa.send({
      to: '081234567890',
      templateKey: 'order_shipped',
      message: 'Pesanan sedang dikirim.',
    });

    expect(res.status).toBe('sent');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('rate limiter adapter', () => {
  beforeEach(() => {
    resetMemoryRateLimiter();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    resetMemoryRateLimiter();
  });

  it('enforces sliding window limits and recovers after window expires', async () => {
    const limiter = getRateLimiter({ env: STAGING_ENV });

    const r1 = await limiter.check({ key: 'ip:1.2.3.4', limit: 2, windowMs: 10000 });
    const r2 = await limiter.check({ key: 'ip:1.2.3.4', limit: 2, windowMs: 10000 });
    const r3 = await limiter.check({ key: 'ip:1.2.3.4', limit: 2, windowMs: 10000 });

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    vi.advanceTimersByTime(10001);
    const r4 = await limiter.check({ key: 'ip:1.2.3.4', limit: 2, windowMs: 10000 });
    expect(r4.allowed).toBe(true);
  });

  it('rejects memory rate limiter in production', () => {
    expect(() =>
      getRateLimiter({
        env: { ...PROD_ENV, RATE_LIMIT_DRIVER: 'memory' },
      }),
    ).toThrow(/memory.*production/i);
  });
});

describe('turnstile adapter', () => {
  it('bypasses only when TURNSTILE_ENABLED is false in non-production', async () => {
    const res = await verifyTurnstileToken('', '127.0.0.1', { env: STAGING_ENV });
    expect(res).toEqual({ success: true, bypassed: true });
  });

  it('verifies token against Cloudflare siteverify when enabled', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );

    const missing = await verifyTurnstileToken('', '1.2.3.4', {
      env: PROD_ENV,
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect(missing.success).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    const ok = await verifyTurnstileToken('valid-cf-token', '1.2.3.4', {
      env: PROD_ENV,
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect(ok).toEqual({ success: true, bypassed: false, errorCodes: undefined });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects bypassing turnstile in production', async () => {
    await expect(
      verifyTurnstileToken('tok', '1.2.3.4', {
        env: { ...PROD_ENV, TURNSTILE_ENABLED: false },
      }),
    ).rejects.toThrow(/production/i);
  });
});

describe('additional adapter drivers', () => {
  it('calls Midtrans Snap API on createPayment and Upstash pipeline on rate limit check', async () => {
    const midtransFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          token: 'snap-tok-1',
          redirect_url: 'https://app.midtrans.com/snap/v2/vtweb/snap-tok-1',
        }),
        { status: 201 },
      ),
    );
    const payment = getPaymentAdapter(
      PROD_ENV,
      midtransFetch as unknown as typeof fetch,
    );
    const created = await payment.createPayment({
      orderId: 'PTW-20261210-000003',
      amount: 185000,
      customerName: 'Sari',
      customerWa: '6281234567890',
      orderAccessToken: 'tok-xyz',
    });
    expect(created.snapToken).toBe('snap-tok-1');
    expect(midtransFetch).toHaveBeenCalledTimes(1);

    const upstashFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ result: [1, 3] }),
        { status: 200 },
      ),
    );
    const limiter = getRateLimiter({
      env: PROD_ENV,
      fetchFn: upstashFetch as unknown as typeof fetch,
    });
    const res = await limiter.check({
      key: 'checkout:ip',
      limit: 5,
      windowMs: 60000,
    });
    expect(res.allowed).toBe(true);
    expect(res.remaining).toBe(2);
    expect(upstashFetch).toHaveBeenCalledTimes(1);
  });

  it('rejects Xendit createPayment when XENDIT_SECRET_KEY is unset even if MIDTRANS_SERVER_KEY is set', async () => {
    const prevXendit = process.env.XENDIT_SECRET_KEY;
    delete process.env.XENDIT_SECRET_KEY;
    try {
      const adapter = getPaymentAdapter({
        ...PROD_ENV,
        PAYMENT_DRIVER: 'xendit',
        MIDTRANS_SERVER_KEY: 'midtrans-key-present',
      });
      await expect(
        adapter.createPayment({
          orderId: 'PTW-20261210-000005',
          amount: 100000,
          customerName: 'Dina',
          customerWa: '6281234567890',
          orderAccessToken: 'tok-xen',
        }),
      ).rejects.toThrow(/XENDIT_SECRET_KEY/);
    } finally {
      if (prevXendit !== undefined) {
        process.env.XENDIT_SECRET_KEY = prevXendit;
      }
    }
  });

  it('maps Xendit FAILED/CANCELLED/REFUNDED statuses and keeps fallback eventId unique per status', () => {
    const prevToken = process.env.XENDIT_WEBHOOK_TOKEN;
    process.env.XENDIT_WEBHOOK_TOKEN = 'xen-cb-secret-123';
    try {
      const adapter = getPaymentAdapter({
        ...PROD_ENV,
        PAYMENT_DRIVER: 'xendit',
      });
      const headers = { 'x-callback-token': 'xen-cb-secret-123' };

      const pending = adapter.verifyWebhook(
        { external_id: 'PTW-1', status: 'PENDING', amount: 50000 },
        headers,
      );
      const paid = adapter.verifyWebhook(
        { external_id: 'PTW-1', status: 'PAID', paid_amount: 50000 },
        headers,
      );
      const failed = adapter.verifyWebhook(
        { external_id: 'PTW-1', status: 'FAILED', amount: 50000 },
        headers,
      );
      const cancelled = adapter.verifyWebhook(
        { external_id: 'PTW-1', status: 'CANCELLED', amount: 50000 },
        headers,
      );
      const refunded = adapter.verifyWebhook(
        { external_id: 'PTW-1', status: 'REFUNDED', amount: 50000 },
        headers,
      );

      expect(pending.outcome).toBe('pending');
      expect(paid.outcome).toBe('paid');
      expect(failed.outcome).toBe('failed');
      expect(cancelled.outcome).toBe('failed');
      expect(refunded.outcome).toBe('refunded');
      expect(pending.eventId).not.toBe(paid.eventId);
      expect(failed.eventId).not.toBe(paid.eventId);
    } finally {
      if (prevToken !== undefined) {
        process.env.XENDIT_WEBHOOK_TOKEN = prevToken;
      } else {
        delete process.env.XENDIT_WEBHOOK_TOKEN;
      }
    }
  });

  it('formats Bahasa Indonesia WhatsApp templates without em dashes', () => {
    const msg = formatOrderWhatsappMessage('order_shipped', {
      orderId: 'PTW-20261210-000004',
      customerName: 'Andi',
      courierName: 'JNE',
      trackingNumber: 'JNE999',
    });
    expect(msg).toContain('PTW-20261210-000004');
    expect(msg).toContain('JNE999');
    expect(msg).not.toContain('—');
  });
});
