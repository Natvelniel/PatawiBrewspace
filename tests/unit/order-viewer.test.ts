import crypto from 'node:crypto';
import type postgres from 'postgres';
import { describe, expect, it } from 'vitest';
import { getOrderForViewer } from '@/lib/services/order-state';
import type { ServerEnv } from '@/lib/config/env';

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
  CRON_SECRET: 'staging-cron-secret-value-for-hmac-tests-32',
};

const PROD_ENV: ServerEnv = {
  ...STAGING_ENV,
  APP_ENV: 'production',
  PAYMENT_DRIVER: 'midtrans',
  RATE_LIMIT_DRIVER: 'upstash',
  TURNSTILE_ENABLED: true,
  WHATSAPP_DRIVER: 'fonnte',
};

const RAW_TOKEN = 'tok_order_viewer_secret_123456';
const OWNER_ID = '99999999-9999-4999-8999-999999999901';
const OTHER_ID = '99999999-9999-4999-8999-999999999902';
const ADMIN_ID = '99999999-9999-4999-8999-999999999999';

function makeViewerSql() {
  const tokenHash = crypto.createHash('sha256').update(RAW_TOKEN).digest('hex');

  const runner = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim().toUpperCase();
    if (query.includes('FROM PUBLIC.ORDERS')) {
      const id = String(values[0]);
      if (id !== 'PTW-VIEW-001') return [];
      return [
        {
          id: 'PTW-VIEW-001',
          user_id: OWNER_ID,
          token_hash: tokenHash,
          idempotency_key: 'secret-idem-key',
          customer_name: 'Budi Santoso',
          customer_wa: '6281234567890',
          shipping_method: 'self_pickup',
          shipping_address: '',
          shipping_area_code: null,
          courier_name: null,
          tracking_number: null,
          is_member_pricing: false,
          subtotal: 85000,
          shipping_cost: 0,
          discount_total: 0,
          grand_total: 85000,
          status: 'Menunggu Pembayaran',
          payment_status: 'unpaid',
          payment_provider: 'simulator',
          payment_ref: 'SIM-1',
          payment_url: 'https://patawi-beta.vercel.app/orders/PTW-VIEW-001?token=x',
          expires_at: '2026-12-13T04:00:00.000Z',
          paid_at: null,
          note: '',
          cancel_reason: null,
          created_at: '2026-12-13T03:00:00.000Z',
          updated_at: '2026-12-13T03:00:00.000Z',
        },
      ];
    }
    if (query.includes('FROM PUBLIC.USER_PROFILES')) {
      const userId = String(values[0]);
      if (userId === ADMIN_ID) return [{ role: 'admin' }];
      if (userId === OTHER_ID) return [{ role: 'customer' }];
      return [];
    }
    if (query.includes('FROM PUBLIC.ORDER_ITEMS')) {
      return [
        {
          id: 'oi-1',
          product_id: 'fijne-arabica',
          variant_id: '11111111-1111-4111-8111-000000000001',
          product_name_snapshot: 'Fijne Arabica',
          size_grams_snapshot: 200,
          grind_profile: 'Biji Utuh',
          qty: 1,
          unit_price: 85000,
          line_total: 85000,
        },
      ];
    }
    if (query.includes('FROM PUBLIC.ORDER_STATUS_LOGS')) {
      return [
        {
          id: 'log-1',
          from_status: null,
          to_status: 'Menunggu Pembayaran',
          note: 'Pesanan dibuat',
          created_at: '2026-12-13T03:00:00.000Z',
        },
      ];
    }
    return [];
  };

  return Object.assign(runner, {
    array: <T,>(xs: T[]) => xs,
  }) as unknown as postgres.Sql;
}

describe('getOrderForViewer', () => {
  it('authorizes guest with valid token, hides token_hash/idempotency_key, and gates canSimulate by env', async () => {
    const sql = makeViewerSql();

    const stagingOrder = await getOrderForViewer(
      { orderId: 'PTW-VIEW-001', token: RAW_TOKEN, actor: null },
      { sql, env: STAGING_ENV },
    );
    expect(stagingOrder).not.toBeNull();
    expect(stagingOrder?.id).toBe('PTW-VIEW-001');
    expect(stagingOrder?.canSimulate).toBe(true);
    expect(stagingOrder?.items).toHaveLength(1);
    expect(stagingOrder?.statusLogs).toHaveLength(1);
    expect((stagingOrder as unknown as Record<string, unknown>).token_hash).toBeUndefined();
    expect((stagingOrder as unknown as Record<string, unknown>).idempotency_key).toBeUndefined();

    const prodOrder = await getOrderForViewer(
      { orderId: 'PTW-VIEW-001', token: RAW_TOKEN, actor: null },
      { sql, env: PROD_ENV },
    );
    expect(prodOrder?.canSimulate).toBe(false);
  });

  it('rejects wrong token, unauthenticated guests without token, unconfirmed actors, and unrelated customers', async () => {
    const sql = makeViewerSql();

    await expect(
      getOrderForViewer(
        { orderId: 'PTW-VIEW-001', token: 'wrong-token', actor: null },
        { sql, env: STAGING_ENV },
      ),
    ).resolves.toBeNull();

    await expect(
      getOrderForViewer(
        { orderId: 'PTW-VIEW-001', actor: null },
        { sql, env: STAGING_ENV },
      ),
    ).resolves.toBeNull();

    await expect(
      getOrderForViewer(
        {
          orderId: 'PTW-VIEW-001',
          actor: { userId: OWNER_ID, emailConfirmed: false },
        },
        { sql, env: STAGING_ENV },
      ),
    ).resolves.toBeNull();

    await expect(
      getOrderForViewer(
        {
          orderId: 'PTW-VIEW-001',
          actor: { userId: OTHER_ID, emailConfirmed: true },
        },
        { sql, env: STAGING_ENV },
      ),
    ).resolves.toBeNull();
  });

  it('allows confirmed order owner and admin without token', async () => {
    const sql = makeViewerSql();

    const ownerOrder = await getOrderForViewer(
      {
        orderId: 'PTW-VIEW-001',
        actor: { userId: OWNER_ID, emailConfirmed: true },
      },
      { sql, env: STAGING_ENV },
    );
    expect(ownerOrder?.id).toBe('PTW-VIEW-001');

    const adminOrder = await getOrderForViewer(
      {
        orderId: 'PTW-VIEW-001',
        actor: { userId: ADMIN_ID, emailConfirmed: true },
      },
      { sql, env: STAGING_ENV },
    );
    expect(adminOrder?.id).toBe('PTW-VIEW-001');
  });
});
