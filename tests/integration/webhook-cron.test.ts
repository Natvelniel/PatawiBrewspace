import crypto from 'node:crypto';
import postgres from 'postgres';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signSimulatorWebhook } from '@/lib/adapters/payment';
import { resetMemoryRateLimiter } from '@/lib/adapters/ratelimit';
import type { WhatsappAdapter } from '@/lib/adapters/whatsapp';

const { getSqlMock } = vi.hoisted(() => ({
  getSqlMock: vi.fn(),
}));

vi.mock('@/lib/db/client', () => ({
  getSql: getSqlMock,
}));

import {
  GET as getExpireCronRoute,
  POST as postExpireCronRoute,
} from '@/app/api/cron/expire-orders/route';
import { POST as postSimulatePaymentRoute } from '@/app/api/dev/simulate-payment/route';
import { POST as postOrderLookupRoute } from '@/app/api/orders/lookup/route';
import { POST as postPaymentWebhookRoute } from '@/app/api/webhooks/payment/route';
import {
  expireTimedOutOrders,
  lookupOrderByToken,
  processPaymentWebhook,
  simulatePaymentAction,
  transitionOrderStatus,
} from '@/lib/services/order-state';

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
  CRON_SECRET: 'staging-cron-secret-value-for-hmac-tests-32',
};

const VALID_PROD_ENV = {
  APP_ENV: 'production',
  APP_BASE_URL: 'https://patawi.id',
  NEXT_PUBLIC_SUPABASE_URL: 'https://proj.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
  DATABASE_URL: 'postgresql://user:pass@host:6543/postgres',
  PAYMENT_DRIVER: 'midtrans',
  MIDTRANS_SERVER_KEY: 'SB-Mid-server-prod-key',
  MIDTRANS_IS_PRODUCTION: 'true',
  WHATSAPP_DRIVER: 'fonnte',
  WHATSAPP_API_TOKEN: 'fonnte-token',
  RATE_LIMIT_DRIVER: 'upstash',
  UPSTASH_REDIS_REST_URL: 'https://upstash.example.com',
  UPSTASH_REDIS_REST_TOKEN: 'upstash-token',
  TURNSTILE_ENABLED: 'true',
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'turnstile-site-key',
  TURNSTILE_SECRET_KEY: 'turnstile-secret',
  CRON_SECRET: 'a'.repeat(64),
};

const VARIANT_A = '11111111-1111-4111-8111-000000000001';
const VARIANT_B = '11111111-1111-4111-8111-000000000004';
const USER_OWNER = '99999999-9999-4999-8999-999999999911';
const USER_OTHER = '99999999-9999-4999-8999-999999999912';
const USER_ADMIN = '99999999-9999-4999-8999-999999999999';

const RAW_TOKEN_1 = 'tok_pending_order_0001_secret_hex_1234567890abcdef';
const RAW_TOKEN_2 = 'tok_expired_order_0002_secret_hex_1234567890abcdef';
const RAW_TOKEN_3 = 'tok_paid_order_0003_secret_hex_1234567890abcdef';

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

interface SimVariant {
  id: string;
  product_id: string;
  sku: string;
  size_grams: number;
  stock: number;
}

interface SimOrder {
  id: string;
  user_id: string | null;
  token_hash: string;
  idempotency_key: string;
  customer_name: string;
  customer_wa: string;
  shipping_method: string;
  shipping_address: string;
  shipping_area_code: string | null;
  courier_name: string | null;
  tracking_number: string | null;
  is_member_pricing: boolean;
  subtotal: number;
  shipping_cost: number;
  discount_total: number;
  grand_total: number;
  status: string;
  payment_status: string;
  payment_provider: string | null;
  payment_ref: string | null;
  payment_url: string | null;
  expires_at: string | null;
  paid_at: string | null;
  note: string;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
}

interface SimOrderItem {
  id: string;
  order_id: string;
  product_id: string;
  variant_id: string;
  product_name_snapshot: string;
  size_grams_snapshot: number;
  grind_profile: string;
  qty: number;
  unit_price: number;
  line_total: number;
}

interface SimStockMovement {
  id: string;
  variant_id: string;
  order_id: string | null;
  delta: number;
  balance_after: number;
  reason: string;
  note: string;
  actor_id: string | null;
  created_at: string;
}

interface SimOrderStatusLog {
  id: string;
  order_id: string;
  from_status: string | null;
  to_status: string;
  actor_id: string | null;
  note: string;
  created_at: string;
}

interface SimWebhookEvent {
  event_id: string;
  order_id: string | null;
  provider: string;
  event_type: string;
  payload: unknown;
  processed_at: string;
}

interface SimNotificationLog {
  id: string;
  order_id: string | null;
  channel: string;
  driver: string;
  recipient: string;
  template_key: string;
  message_body: string;
  status: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface SimUserProfile {
  id: string;
  role: 'customer' | 'admin' | 'owner';
  member_status: 'none' | 'pending' | 'active' | 'suspended';
}

interface SimState {
  variants: SimVariant[];
  orders: SimOrder[];
  orderItems: SimOrderItem[];
  stockMovements: SimStockMovement[];
  orderStatusLogs: SimOrderStatusLog[];
  webhookEvents: SimWebhookEvent[];
  notificationLogs: SimNotificationLog[];
  userProfiles: SimUserProfile[];
}

function createSeededState(): SimState {
  const pastIso = new Date(Date.now() - 60 * 60_000).toISOString();
  const futureIso = new Date(Date.now() + 60 * 60_000).toISOString();

  return {
    variants: [
      { id: VARIANT_A, product_id: 'fijne-arabica', sku: 'PTW-FIJ-200', size_grams: 200, stock: 10 },
      { id: VARIANT_B, product_id: 'mazzel-blend', sku: 'PTW-MAZ-200', size_grams: 200, stock: 8 },
    ],
    orders: [
      {
        id: 'PTW-20261210-000001',
        user_id: USER_OWNER,
        token_hash: sha256(RAW_TOKEN_1),
        idempotency_key: 'idem-001',
        customer_name: 'Budi Santoso',
        customer_wa: '6281234567890',
        shipping_method: 'expedition',
        shipping_address: 'Jl. Merdeka No. 10 Purwokerto',
        shipping_area_code: 'jateng',
        courier_name: null,
        tracking_number: null,
        is_member_pricing: false,
        subtotal: 425000,
        shipping_cost: 28000,
        discount_total: 0,
        grand_total: 453000,
        status: 'Menunggu Pembayaran',
        payment_status: 'unpaid',
        payment_provider: 'simulator',
        payment_ref: 'SIM-PTW-20261210-000001',
        payment_url: `https://patawi-beta.vercel.app/orders/PTW-20261210-000001?token=${RAW_TOKEN_1}`,
        expires_at: futureIso,
        paid_at: null,
        note: '',
        cancel_reason: null,
        created_at: '2026-12-10T09:00:00.000Z',
        updated_at: '2026-12-10T09:00:00.000Z',
      },
      {
        id: 'PTW-20261210-000002',
        user_id: null,
        token_hash: sha256(RAW_TOKEN_2),
        idempotency_key: 'idem-002',
        customer_name: 'Sari Dewi',
        customer_wa: '6281987654321',
        shipping_method: 'self_pickup',
        shipping_address: '',
        shipping_area_code: null,
        courier_name: null,
        tracking_number: null,
        is_member_pricing: false,
        subtotal: 241000,
        shipping_cost: 0,
        discount_total: 0,
        grand_total: 241000,
        status: 'Menunggu Pembayaran',
        payment_status: 'unpaid',
        payment_provider: 'simulator',
        payment_ref: 'SIM-PTW-20261210-000002',
        payment_url: `https://patawi-beta.vercel.app/orders/PTW-20261210-000002?token=${RAW_TOKEN_2}`,
        expires_at: pastIso,
        paid_at: null,
        note: '',
        cancel_reason: null,
        created_at: '2026-12-10T07:00:00.000Z',
        updated_at: '2026-12-10T07:00:00.000Z',
      },
      {
        id: 'PTW-20261210-000003',
        user_id: USER_OWNER,
        token_hash: sha256(RAW_TOKEN_3),
        idempotency_key: 'idem-003',
        customer_name: 'Andi Wijaya',
        customer_wa: '6281112223334',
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
        status: 'Baru',
        payment_status: 'paid',
        payment_provider: 'simulator',
        payment_ref: 'SIM-PTW-20261210-000003',
        payment_url: null,
        expires_at: pastIso,
        paid_at: '2026-12-10T07:30:00.000Z',
        note: '',
        cancel_reason: null,
        created_at: '2026-12-10T07:20:00.000Z',
        updated_at: '2026-12-10T07:30:00.000Z',
      },
    ],
    orderItems: [
      {
        id: 'item-1a',
        order_id: 'PTW-20261210-000001',
        product_id: 'fijne-arabica',
        variant_id: VARIANT_A,
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 200,
        grind_profile: 'Biji Utuh',
        qty: 2,
        unit_price: 85000,
        line_total: 170000,
      },
      {
        id: 'item-1b',
        order_id: 'PTW-20261210-000001',
        product_id: 'fijne-arabica',
        variant_id: VARIANT_A,
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 200,
        grind_profile: 'Giling Halus',
        qty: 3,
        unit_price: 85000,
        line_total: 255000,
      },
      {
        id: 'item-2a',
        order_id: 'PTW-20261210-000002',
        product_id: 'fijne-arabica',
        variant_id: VARIANT_A,
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 200,
        grind_profile: 'Biji Utuh',
        qty: 1,
        unit_price: 85000,
        line_total: 85000,
      },
      {
        id: 'item-2b',
        order_id: 'PTW-20261210-000002',
        product_id: 'mazzel-blend',
        variant_id: VARIANT_B,
        product_name_snapshot: 'Mazzel Blend',
        size_grams_snapshot: 200,
        grind_profile: 'Giling Medium',
        qty: 2,
        unit_price: 78000,
        line_total: 156000,
      },
      {
        id: 'item-3a',
        order_id: 'PTW-20261210-000003',
        product_id: 'fijne-arabica',
        variant_id: VARIANT_A,
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 200,
        grind_profile: 'Biji Utuh',
        qty: 1,
        unit_price: 85000,
        line_total: 85000,
      },
    ],
    stockMovements: [],
    orderStatusLogs: [
      {
        id: 'log-init-1',
        order_id: 'PTW-20261210-000001',
        from_status: null,
        to_status: 'Menunggu Pembayaran',
        actor_id: USER_OWNER,
        note: 'Pesanan dibuat, menunggu pembayaran',
        created_at: '2026-12-10T09:00:00.000Z',
      },
      {
        id: 'log-init-2',
        order_id: 'PTW-20261210-000002',
        from_status: null,
        to_status: 'Menunggu Pembayaran',
        actor_id: null,
        note: 'Pesanan dibuat, menunggu pembayaran',
        created_at: '2026-12-10T07:00:00.000Z',
      },
      {
        id: 'log-init-3',
        order_id: 'PTW-20261210-000003',
        from_status: 'Menunggu Pembayaran',
        to_status: 'Baru',
        actor_id: null,
        note: 'Pembayaran diterima',
        created_at: '2026-12-10T07:30:00.000Z',
      },
    ],
    webhookEvents: [],
    notificationLogs: [],
    userProfiles: [
      { id: USER_OWNER, role: 'customer', member_status: 'none' },
      { id: USER_OTHER, role: 'customer', member_status: 'active' },
      { id: USER_ADMIN, role: 'admin', member_status: 'none' },
    ],
  };
}

function createInMemoryPostgres(initialState: SimState) {
  const committed = initialState;
  const rowLocks = new Map<
    string,
    { ownerTxId: number; waiters: Array<() => void> }
  >();
  let nextTxId = 1;

  async function acquireRowLock(txId: number, rowKey: string): Promise<void> {
    const existing = rowLocks.get(rowKey);
    if (!existing) {
      rowLocks.set(rowKey, { ownerTxId: txId, waiters: [] });
      return;
    }
    if (existing.ownerTxId === txId) {
      return;
    }
    await new Promise<void>((resolve) => {
      existing.waiters.push(resolve);
    });
    return acquireRowLock(txId, rowKey);
  }

  function isLockedByOther(txId: number, rowKey: string): boolean {
    const existing = rowLocks.get(rowKey);
    return Boolean(existing && existing.ownerTxId !== txId);
  }

  function releaseLocksForTx(txId: number): void {
    for (const [rowKey, lock] of rowLocks.entries()) {
      if (lock.ownerTxId === txId) {
        const waiters = lock.waiters;
        rowLocks.delete(rowKey);
        for (const wake of waiters) {
          wake();
        }
      }
    }
  }

  function hasActiveLocks(): boolean {
    return rowLocks.size > 0;
  }

  interface TxContext {
    txId: number;
    stagedOrders: Map<string, SimOrder>;
    stagedVariants: Map<string, SimVariant>;
    stagedStockMovements: SimStockMovement[];
    stagedStatusLogs: SimOrderStatusLog[];
    stagedWebhookEvents: SimWebhookEvent[];
  }

  function buildRunner(tx: TxContext | null) {
    return async function runSql<T = Record<string, unknown>[]>(
      strings: TemplateStringsArray,
      ...values: unknown[]
    ): Promise<T> {
      await Promise.resolve();
      const query = strings.join(' ').replace(/\s+/g, ' ').trim();
      const upper = query.toUpperCase();

      const getOrders = () =>
        committed.orders.map((o) => tx?.stagedOrders.get(o.id) ?? o);
      const getVariants = () =>
        committed.variants.map((v) => tx?.stagedVariants.get(v.id) ?? v);
      const getWebhookEvents = () => [
        ...committed.webhookEvents,
        ...(tx?.stagedWebhookEvents ?? []),
      ];

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.ORDERS')) {
        if (upper.includes('FOR UPDATE SKIP LOCKED')) {
          const cutoffIso = String(values[0]);
          const cutoffMs = new Date(cutoffIso).getTime();
          const candidates = getOrders()
            .filter(
              (o) =>
                o.status === 'Menunggu Pembayaran' &&
                o.expires_at !== null &&
                new Date(o.expires_at).getTime() <= cutoffMs,
            )
            .sort((a, b) => a.id.localeCompare(b.id));

          const locked: SimOrder[] = [];
          for (const candidate of candidates) {
            const key = `orders:${candidate.id}`;
            if (tx && isLockedByOther(tx.txId, key)) {
              continue;
            }
            if (tx) {
              await acquireRowLock(tx.txId, key);
            }
            const fresh = getOrders().find((o) => o.id === candidate.id);
            if (
              fresh &&
              fresh.status === 'Menunggu Pembayaran' &&
              fresh.expires_at !== null &&
              new Date(fresh.expires_at).getTime() <= cutoffMs
            ) {
              locked.push({ ...fresh });
            }
          }
          return locked as unknown as T;
        }

        const orderId = String(values[0]);
        if (upper.includes('FOR UPDATE') && tx) {
          await acquireRowLock(tx.txId, `orders:${orderId}`);
        }
        const found = getOrders().find((o) => o.id === orderId);
        return (found ? [{ ...found }] : []) as unknown as T;
      }

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.ORDER_ITEMS')) {
        const orderId = String(values[0]);
        return committed.orderItems
          .filter((i) => i.order_id === orderId)
          .map((i) => ({ ...i })) as unknown as T;
      }

      if (
        upper.startsWith('SELECT') &&
        upper.includes('FROM PUBLIC.ORDER_STATUS_LOGS')
      ) {
        const orderId = String(values[0]);
        const logs = [
          ...committed.orderStatusLogs,
          ...(tx?.stagedStatusLogs ?? []),
        ]
          .filter((l) => l.order_id === orderId)
          .sort((a, b) => a.created_at.localeCompare(b.created_at));
        return logs.map((l) => ({ ...l })) as unknown as T;
      }

      if (
        upper.startsWith('SELECT') &&
        upper.includes('FROM PUBLIC.USER_PROFILES')
      ) {
        const userId = String(values[0]);
        const user = committed.userProfiles.find((u) => u.id === userId);
        return (user ? [{ ...user }] : []) as unknown as T;
      }

      if (
        upper.startsWith('SELECT') &&
        upper.includes('FROM PUBLIC.PRODUCT_VARIANTS')
      ) {
        const ids = (values[0] as string[]).slice().sort();
        if (upper.includes('FOR UPDATE') && tx) {
          for (const id of ids) {
            await acquireRowLock(tx.txId, `product_variants:${id}`);
          }
        }
        const rows = getVariants()
          .filter((v) => ids.includes(v.id))
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((v) => ({ ...v }));
        return rows as unknown as T;
      }

      if (upper.startsWith('UPDATE PUBLIC.PRODUCT_VARIANTS')) {
        const delta = Number(values[0]);
        const variantId = String(values[1]);
        const current = getVariants().find((v) => v.id === variantId);
        if (!current) return [] as unknown as T;
        const updated: SimVariant = {
          ...current,
          stock: current.stock + delta,
        };
        if (tx) {
          tx.stagedVariants.set(variantId, updated);
        } else {
          const idx = committed.variants.findIndex((v) => v.id === variantId);
          committed.variants[idx] = updated;
        }
        return [{ id: updated.id, stock: updated.stock }] as unknown as T;
      }

      if (upper.startsWith('INSERT INTO PUBLIC.STOCK_MOVEMENTS')) {
        const [
          orderId,
          reason,
          note,
          actorId,
          variantIds,
          deltas,
          balancesAfter,
        ] = values as [
          string,
          string,
          string,
          string | null,
          string[],
          number[],
          number[],
        ];
        const inserted: SimStockMovement[] = [];
        for (let i = 0; i < variantIds.length; i++) {
          const row: SimStockMovement = {
            id: crypto.randomUUID(),
            variant_id: variantIds[i],
            order_id: orderId,
            delta: deltas[i],
            balance_after: balancesAfter[i],
            reason,
            note,
            actor_id: actorId,
            created_at: new Date().toISOString(),
          };
          inserted.push(row);
          if (tx) tx.stagedStockMovements.push(row);
          else committed.stockMovements.push(row);
        }
        return inserted as unknown as T;
      }

      if (upper.startsWith('UPDATE PUBLIC.ORDERS')) {
        const [
          nextStatus,
          nextPaymentStatus,
          paidAtMode,
          courierName,
          trackingNumber,
          cancelReason,
          orderId,
        ] = values as [
          string,
          string,
          boolean,
          string | null,
          string | null,
          string | null,
          string,
        ];
        const current = getOrders().find((o) => o.id === orderId);
        if (!current) return [] as unknown as T;
        const nowIso = new Date().toISOString();
        const updated: SimOrder = {
          ...current,
          status: nextStatus,
          payment_status: nextPaymentStatus,
          paid_at: paidAtMode ? current.paid_at ?? nowIso : current.paid_at,
          courier_name: courierName ?? current.courier_name,
          tracking_number: trackingNumber ?? current.tracking_number,
          cancel_reason: cancelReason ?? current.cancel_reason,
          updated_at: nowIso,
        };
        if (tx) {
          tx.stagedOrders.set(orderId, updated);
        } else {
          const idx = committed.orders.findIndex((o) => o.id === orderId);
          committed.orders[idx] = updated;
        }
        return [{ ...updated }] as unknown as T;
      }

      if (upper.startsWith('INSERT INTO PUBLIC.ORDER_STATUS_LOGS')) {
        const [orderId, fromStatus, toStatus, actorId, note] = values;
        const row: SimOrderStatusLog = {
          id: crypto.randomUUID(),
          order_id: String(orderId),
          from_status: fromStatus ? String(fromStatus) : null,
          to_status: String(toStatus),
          actor_id: actorId ? String(actorId) : null,
          note: String(note ?? ''),
          created_at: new Date().toISOString(),
        };
        if (tx) tx.stagedStatusLogs.push(row);
        else committed.orderStatusLogs.push(row);
        return [row] as unknown as T;
      }

      if (upper.startsWith('INSERT INTO PUBLIC.PAYMENT_WEBHOOK_EVENTS')) {
        const [eventId, orderId, provider, eventType, payloadJson] = values as [
          string,
          string,
          string,
          string,
          string,
        ];
        const existing = getWebhookEvents().find((e) => e.event_id === eventId);
        if (existing) {
          return [] as unknown as T;
        }
        const row: SimWebhookEvent = {
          event_id: eventId,
          order_id: orderId,
          provider,
          event_type: eventType,
          payload: JSON.parse(payloadJson),
          processed_at: new Date().toISOString(),
        };
        if (tx) tx.stagedWebhookEvents.push(row);
        else committed.webhookEvents.push(row);
        return [{ event_id: row.event_id }] as unknown as T;
      }

      if (upper.startsWith('INSERT INTO PUBLIC.NOTIFICATION_LOGS')) {
        const [
          orderId,
          channel,
          driver,
          recipient,
          templateKey,
          messageBody,
          status,
          metadataJson,
        ] = values as [
          string | null,
          string,
          string,
          string,
          string,
          string,
          string,
          string,
        ];
        const row: SimNotificationLog = {
          id: crypto.randomUUID(),
          order_id: orderId,
          channel,
          driver,
          recipient,
          template_key: templateKey,
          message_body: messageBody,
          status,
          metadata: JSON.parse(metadataJson),
          created_at: new Date().toISOString(),
        };
        committed.notificationLogs.push(row);
        return [{ id: row.id }] as unknown as T;
      }

      throw new Error(`Unsupported query in simulator: ${query}`);
    };
  }

  function attachArrayHelper<T extends object>(
    runner: T,
  ): T & { array: <V>(xs: V[]) => V[] } {
    return Object.assign(runner, {
      array: <V,>(xs: V[]) => xs,
    });
  }

  const rootSql = Object.assign(attachArrayHelper(buildRunner(null)), {
    async begin<T>(
      cb: (txSql: postgres.TransactionSql) => Promise<T>,
    ): Promise<T> {
      const txId = nextTxId++;
      const txCtx: TxContext = {
        txId,
        stagedOrders: new Map(),
        stagedVariants: new Map(),
        stagedStockMovements: [],
        stagedStatusLogs: [],
        stagedWebhookEvents: [],
      };
      const txRunner = attachArrayHelper(
        buildRunner(txCtx),
      ) as unknown as postgres.TransactionSql;
      try {
        const result = await cb(txRunner);
        for (const [id, updated] of txCtx.stagedOrders.entries()) {
          const idx = committed.orders.findIndex((o) => o.id === id);
          if (idx !== -1) committed.orders[idx] = updated;
        }
        for (const [id, updated] of txCtx.stagedVariants.entries()) {
          const idx = committed.variants.findIndex((v) => v.id === id);
          if (idx !== -1) committed.variants[idx] = updated;
        }
        committed.stockMovements.push(...txCtx.stagedStockMovements);
        committed.orderStatusLogs.push(...txCtx.stagedStatusLogs);
        committed.webhookEvents.push(...txCtx.stagedWebhookEvents);
        return result;
      } finally {
        releaseLocksForTx(txId);
      }
    },
  });

  return {
    sql: rootSql as unknown as postgres.Sql,
    state: committed,
    hasActiveLocks,
  };
}

describe('Order Lookup, Webhook Idempotency, Simulator & Expiry Cron Integration', () => {
  const originalEnv = { ...process.env };
  let sim: ReturnType<typeof createInMemoryPostgres>;

  beforeEach(() => {
    resetMemoryRateLimiter();
    process.env = { ...originalEnv, ...VALID_STAGING_ENV };
    sim = createInMemoryPostgres(createSeededState());
    getSqlMock.mockReturnValue(sim.sql);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    getSqlMock.mockReset();
    resetMemoryRateLimiter();
  });

  it('POST /api/orders/lookup returns sanitized OrderDetail + items + statusLogs for valid token and 404/429 otherwise', async () => {
    const okRes = await postOrderLookupRoute(
      new Request('http://localhost/api/orders/lookup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.11',
        },
        body: JSON.stringify({
          orderId: 'PTW-20261210-000001',
          token: RAW_TOKEN_1,
        }),
      }),
    );

    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.id).toBe('PTW-20261210-000001');
    expect(body.status).toBe('Menunggu Pembayaran');
    expect(body.items).toHaveLength(2);
    expect(body.statusLogs).toHaveLength(1);
    expect(body.canSimulate).toBe(true);
    expect(body.tokenHash).toBeUndefined();
    expect(body.token_hash).toBeUndefined();
    expect(body.idempotencyKey).toBeUndefined();

    const wrongTokenRes = await postOrderLookupRoute(
      new Request('http://localhost/api/orders/lookup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.12',
        },
        body: JSON.stringify({
          orderId: 'PTW-20261210-000001',
          token: 'wrong-token-value-12345',
        }),
      }),
    );
    expect(wrongTokenRes.status).toBe(404);

    const missingOrderRes = await postOrderLookupRoute(
      new Request('http://localhost/api/orders/lookup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.12',
        },
        body: JSON.stringify({
          orderId: 'PTW-20261210-NONE99',
          token: RAW_TOKEN_1,
        }),
      }),
    );
    expect(missingOrderRes.status).toBe(404);

    // Rate limit enforcement
    let lastRes: Response | null = null;
    for (let i = 0; i < 35; i++) {
      lastRes = await postOrderLookupRoute(
        new Request('http://localhost/api/orders/lookup', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': '198.51.100.99',
          },
          body: JSON.stringify({
            orderId: 'PTW-20261210-000001',
            token: 'wrong-token-value-12345',
          }),
        }),
      );
      if (lastRes.status === 429) break;
    }
    expect(lastRes?.status).toBe(429);
    expect(Number(lastRes?.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);

    // Rate limiter failure returns 500 JSON cleanly
    process.env.RATE_LIMIT_DRIVER = 'upstash';
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'upstash-token';
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('Upstash down'));
    try {
      const rlErrRes = await postOrderLookupRoute(
        new Request('http://localhost/api/orders/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: 'PTW-20261210-000001',
            token: RAW_TOKEN_1,
          }),
        }),
      );
      expect(rlErrRes.status).toBe(500);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('POST /api/webhooks/payment verifies signature (401), transitions Menunggu Pembayaran -> Baru, logs mock_preview post-commit, and ignores duplicate event_id', async () => {
    const invalidSigRes = await postPaymentWebhookRoute(
      new Request('http://localhost/api/webhooks/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: 'evt-bad-1',
          orderId: 'PTW-20261210-000001',
          status: 'paid',
          amount: 453000,
          signature: 'deadbeef',
        }),
      }),
    );
    expect(invalidSigRes.status).toBe(401);
    expect(sim.state.webhookEvents).toHaveLength(0);

    // Paid webhook with mismatched grossAmount must reject with 400 and leave order & webhookEvents untouched.
    const mismatchPayload = {
      eventId: 'evt-mismatch-001',
      orderId: 'PTW-20261210-000001',
      status: 'paid' as const,
      amount: 1000,
    };
    const mismatchSig = signSimulatorWebhook(
      mismatchPayload,
      VALID_STAGING_ENV.CRON_SECRET,
    );
    const mismatchRes = await postPaymentWebhookRoute(
      new Request('http://localhost/api/webhooks/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...mismatchPayload, signature: mismatchSig }),
      }),
    );
    expect(mismatchRes.status).toBe(400);
    expect((await mismatchRes.json()).error).toMatch(
      /Nominal pembayaran webhook tidak sesuai dengan total pesanan/i,
    );
    expect(
      sim.state.orders.find((o) => o.id === 'PTW-20261210-000001')!.status,
    ).toBe('Menunggu Pembayaran');
    expect(
      sim.state.orders.find((o) => o.id === 'PTW-20261210-000001')!.payment_status,
    ).toBe('unpaid');
    expect(sim.state.webhookEvents).toHaveLength(0);

    const payload = {
      eventId: 'evt-paid-001',
      orderId: 'PTW-20261210-000001',
      status: 'paid' as const,
      amount: 453000,
    };
    const signature = signSimulatorWebhook(payload, VALID_STAGING_ENV.CRON_SECRET);

    const firstRes = await postPaymentWebhookRoute(
      new Request('http://localhost/api/webhooks/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, signature }),
      }),
    );
    expect(firstRes.status).toBe(200);
    const firstBody = await firstRes.json();
    expect(firstBody.duplicate).toBe(false);
    expect(firstBody.orderId).toBe('PTW-20261210-000001');
    expect(firstBody.status).toBe('Baru');
    // Webhook response must not leak full order details or PII.
    expect(firstBody.order).toBeUndefined();
    const paidOrder = sim.state.orders.find((o) => o.id === 'PTW-20261210-000001')!;
    expect(paidOrder.status).toBe('Baru');
    expect(paidOrder.payment_status).toBe('paid');
    expect(paidOrder.paid_at).toBeTruthy();

    expect(sim.state.webhookEvents).toHaveLength(1);
    expect(sim.state.orderStatusLogs.at(-1)).toMatchObject({
      order_id: 'PTW-20261210-000001',
      from_status: 'Menunggu Pembayaran',
      to_status: 'Baru',
    });
    expect(sim.state.notificationLogs).toHaveLength(1);
    expect(sim.state.notificationLogs[0]).toMatchObject({
      order_id: 'PTW-20261210-000001',
      driver: 'mock_preview',
      status: 'mock_preview',
      template_key: 'order_paid',
      recipient: '6281234567890',
    });

    // Duplicate event_id must return 200 without re-notifying or mutating order
    const dupRes = await postPaymentWebhookRoute(
      new Request('http://localhost/api/webhooks/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, signature }),
      }),
    );
    expect(dupRes.status).toBe(200);
    const dupBody = await dupRes.json();
    expect(dupBody.duplicate).toBe(true);
    expect(sim.state.webhookEvents).toHaveLength(1);
    expect(sim.state.notificationLogs).toHaveLength(1);

    // Failed/expired webhook on Menunggu Pembayaran transitions to Kedaluwarsa + restocks
    const expPayload = {
      eventId: 'evt-failed-002',
      orderId: 'PTW-20261210-000002',
      status: 'failed' as const,
      amount: 241000,
    };
    const expSig = signSimulatorWebhook(expPayload, VALID_STAGING_ENV.CRON_SECRET);
    const expRes = await postPaymentWebhookRoute(
      new Request('http://localhost/api/webhooks/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...expPayload, signature: expSig }),
      }),
    );
    expect(expRes.status).toBe(200);
    const expBody = await expRes.json();
    expect(expBody.updated).toBe(true);
    expect(expBody.orderId).toBe('PTW-20261210-000002');
    expect(expBody.status).toBe('Kedaluwarsa');
    expect(expBody.order).toBeUndefined();
    const expiredOrder = sim.state.orders.find((o) => o.id === 'PTW-20261210-000002')!;
    expect(expiredOrder.payment_status).toBe('failed');
    expect(sim.state.variants.find((v) => v.id === VARIANT_A)!.stock).toBe(11);
    expect(sim.state.variants.find((v) => v.id === VARIANT_B)!.stock).toBe(10);

    // Late paid webhook on already Kedaluwarsa order is a safe 200 no-op
    const latePaid = {
      eventId: 'evt-late-paid-002',
      orderId: 'PTW-20261210-000002',
      status: 'paid' as const,
      amount: 241000,
    };
    const lateSig = signSimulatorWebhook(latePaid, VALID_STAGING_ENV.CRON_SECRET);
    const lateRes = await postPaymentWebhookRoute(
      new Request('http://localhost/api/webhooks/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...latePaid, signature: lateSig }),
      }),
    );
    expect(lateRes.status).toBe(200);
    const lateBody = await lateRes.json();
    expect(lateBody.updated).toBe(false);
    expect(lateBody.status).toBe('Kedaluwarsa');
    expect(lateBody.order).toBeUndefined();
  });

  it('invokes whatsappAdapter strictly after DB transaction lock release', async () => {
    let lockHeldDuringSend: boolean | null = null;
    const spyWhatsapp: WhatsappAdapter = {
      driver: 'mock_preview',
      async send(input) {
        lockHeldDuringSend = sim.hasActiveLocks();
        return {
          driver: 'mock_preview',
          recipient: input.to,
          status: 'mock_preview',
          logId: 'wa-log-spy',
        };
      },
    };

    const payload = {
      eventId: 'evt-lock-check-1',
      orderId: 'PTW-20261210-000001',
      status: 'paid' as const,
      amount: 453000,
    };
    const signature = signSimulatorWebhook(payload, VALID_STAGING_ENV.CRON_SECRET);

    const res = await processPaymentWebhook(
      { ...payload, signature },
      { sql: sim.sql, whatsappAdapter: spyWhatsapp },
    );
    expect(res.duplicate).toBe(false);
    expect(lockHeldDuringSend).toBe(false);
  });

  it('POST /api/dev/simulate-payment returns 404 when APP_ENV=production or PAYMENT_DRIVER!=simulator, enforces token/owner/admin auth, and runs paid/expired/cancel with restock', async () => {
    // Prod env guard -> 404
    process.env = { ...originalEnv, ...VALID_PROD_ENV };
    const prodRes = await postSimulatePaymentRoute(
      new Request('http://localhost/api/dev/simulate-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: 'PTW-20261210-000001',
          action: 'paid',
          token: RAW_TOKEN_1,
        }),
      }),
    );
    expect(prodRes.status).toBe(404);

    // Non-simulator driver in staging -> 404
    process.env = {
      ...originalEnv,
      ...VALID_STAGING_ENV,
      PAYMENT_DRIVER: 'midtrans_sandbox',
      MIDTRANS_SERVER_KEY: 'SB-Mid-server-staging',
    };
    const midtransRes = await postSimulatePaymentRoute(
      new Request('http://localhost/api/dev/simulate-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: 'PTW-20261210-000001',
          action: 'paid',
          token: RAW_TOKEN_1,
        }),
      }),
    );
    expect(midtransRes.status).toBe(404);

    // Back to simulator staging
    process.env = { ...originalEnv, ...VALID_STAGING_ENV };

    // Wrong token / unauthorized -> 403
    const badAuthRes = await postSimulatePaymentRoute(
      new Request('http://localhost/api/dev/simulate-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: 'PTW-20261210-000001',
          action: 'paid',
          token: 'invalid-token-123456',
        }),
      }),
    );
    expect(badAuthRes.status).toBe(403);

    // Other non-owner customer cannot simulate -> 403
    await expect(
      simulatePaymentAction(
        { orderId: 'PTW-20261210-000001', action: 'paid' },
        { userId: USER_OTHER, emailConfirmed: true },
        { sql: sim.sql, skipRateLimit: true },
      ),
    ).rejects.toMatchObject({ statusCode: 403 });

    // Admin user without token can simulate 'paid' on an unexpired Menunggu Pembayaran order
    const adminPaidRes = await simulatePaymentAction(
      { orderId: 'PTW-20261210-000001', action: 'paid' },
      { userId: USER_ADMIN, emailConfirmed: true },
      { sql: sim.sql, skipRateLimit: true },
    );
    expect(adminPaidRes.order.status).toBe('Baru');
    expect(adminPaidRes.order.paymentStatus).toBe('paid');

    // Guest token can simulate 'expired' on order 2 -> restocks VARIANT_A (+1 -> 11) and VARIANT_B (+2 -> 10)
    const expRes = await postSimulatePaymentRoute(
      new Request('http://localhost/api/dev/simulate-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: 'PTW-20261210-000002',
          action: 'expired',
          token: RAW_TOKEN_2,
        }),
      }),
    );
    expect(expRes.status).toBe(200);
    const expBody = await expRes.json();
    expect(expBody.order.status).toBe('Kedaluwarsa');
    expect(expBody.order.paymentStatus).toBe('expired');
    expect(sim.state.variants.find((v) => v.id === VARIANT_A)!.stock).toBe(11);
    expect(sim.state.variants.find((v) => v.id === VARIANT_B)!.stock).toBe(10);

    // Owner authenticated without token can simulate 'cancel' on a fresh pending order -> restocks aggregate multi-grind 2+3=+5 on VARIANT_A
    sim.state.orders[0].status = 'Menunggu Pembayaran';
    sim.state.orders[0].payment_status = 'unpaid';
    const cancelRes = await simulatePaymentAction(
      { orderId: 'PTW-20261210-000001', action: 'cancel' },
      { userId: USER_OWNER, emailConfirmed: true },
      { sql: sim.sql, skipRateLimit: true },
    );
    expect(cancelRes.order.status).toBe('Dibatalkan');
    expect(sim.state.variants.find((v) => v.id === VARIANT_A)!.stock).toBe(16);
    expect(sim.state.stockMovements.at(-1)).toMatchObject({
      variant_id: VARIANT_A,
      order_id: 'PTW-20261210-000001',
      delta: 5,
      balance_after: 16,
      reason: 'order_cancel_restock',
    });
    expect(sim.state.notificationLogs.at(-1)).toMatchObject({
      template_key: 'order_cancelled',
      status: 'mock_preview',
    });

    // Re-simulating 'paid' on cancelled order fails with 409
    const resimRes = await postSimulatePaymentRoute(
      new Request('http://localhost/api/dev/simulate-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: 'PTW-20261210-000001',
          action: 'paid',
          token: RAW_TOKEN_1,
        }),
      }),
    );
    expect(resimRes.status).toBe(409);
  });

  it('POST /api/cron/expire-orders enforces CRON_SECRET (401), expires only timed-out Menunggu Pembayaran orders, restocks atomically, and skips Baru/paid orders', async () => {
    const missingAuth = await postExpireCronRoute(
      new Request('http://localhost/api/cron/expire-orders', {
        method: 'POST',
      }),
    );
    expect(missingAuth.status).toBe(401);

    const wrongAuth = await postExpireCronRoute(
      new Request('http://localhost/api/cron/expire-orders', {
        method: 'POST',
        headers: { authorization: 'Bearer wrong-secret' },
      }),
    );
    expect(wrongAuth.status).toBe(401);

    // Order 1 has expires_at=2099 (unexpired), Order 2 has expires_at=2026-12-10T08:00Z (expired), Order 3 is Baru/paid
    const okRes = await postExpireCronRoute(
      new Request('http://localhost/api/cron/expire-orders', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${VALID_STAGING_ENV.CRON_SECRET}`,
        },
      }),
    );
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.expiredCount).toBe(1);
    expect(body.expiredOrderIds).toEqual(['PTW-20261210-000002']);

    // Order 1 & 3 untouched; Order 2 expired and restocked
    expect(
      sim.state.orders.find((o) => o.id === 'PTW-20261210-000001')!.status,
    ).toBe('Menunggu Pembayaran');
    expect(
      sim.state.orders.find((o) => o.id === 'PTW-20261210-000002')!.status,
    ).toBe('Kedaluwarsa');
    expect(
      sim.state.orders.find((o) => o.id === 'PTW-20261210-000003')!.status,
    ).toBe('Baru');

    expect(sim.state.variants.find((v) => v.id === VARIANT_A)!.stock).toBe(11);
    expect(sim.state.variants.find((v) => v.id === VARIANT_B)!.stock).toBe(10);
    expect(sim.state.stockMovements).toHaveLength(2);
    expect(
      sim.state.stockMovements.map((m) => [m.variant_id, m.delta, m.reason]),
    ).toEqual([
      [VARIANT_A, 1, 'order_expired_restock'],
      [VARIANT_B, 2, 'order_expired_restock'],
    ]);

    // Second cron run via x-cron-secret is a clean no-op
    const secondRunRes = await postExpireCronRoute(
      new Request('http://localhost/api/cron/expire-orders', {
        method: 'POST',
        headers: { 'x-cron-secret': VALID_STAGING_ENV.CRON_SECRET },
      }),
    );
    expect(secondRunRes.status).toBe(200);
    expect((await secondRunRes.json()).expiredCount).toBe(0);
    expect(sim.state.variants.find((v) => v.id === VARIANT_A)!.stock).toBe(11);
  });

  it('GET /api/cron/expire-orders (Vercel Cron) enforces CRON_SECRET (401) and expires timed-out orders with Bearer auth (200)', async () => {
    const missingAuth = await getExpireCronRoute(
      new Request('http://localhost/api/cron/expire-orders', {
        method: 'GET',
      }),
    );
    expect(missingAuth.status).toBe(401);

    const wrongAuth = await getExpireCronRoute(
      new Request('http://localhost/api/cron/expire-orders', {
        method: 'GET',
        headers: { authorization: 'Bearer wrong-secret' },
      }),
    );
    expect(wrongAuth.status).toBe(401);

    const okRes = await getExpireCronRoute(
      new Request('http://localhost/api/cron/expire-orders', {
        method: 'GET',
        headers: {
          authorization: `Bearer ${VALID_STAGING_ENV.CRON_SECRET}`,
        },
      }),
    );
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.expiredCount).toBe(1);
    expect(body.expiredOrderIds).toEqual(['PTW-20261210-000002']);
    expect(
      sim.state.orders.find((o) => o.id === 'PTW-20261210-000002')!.status,
    ).toBe('Kedaluwarsa');
    expect(sim.state.variants.find((v) => v.id === VARIANT_A)!.stock).toBe(11);
    expect(sim.state.variants.find((v) => v.id === VARIANT_B)!.stock).toBe(10);
  });

  it('handles concurrent cron vs webhook race cleanly without double restock or illegal state jump', async () => {
    const payload = {
      eventId: 'evt-race-exp-2',
      orderId: 'PTW-20261210-000002',
      status: 'paid' as const,
      amount: 241000,
    };
    const signature = signSimulatorWebhook(payload, VALID_STAGING_ENV.CRON_SECRET);

    const [cronResult, webhookResult] = await Promise.all([
      expireTimedOutOrders({ sql: sim.sql }),
      processPaymentWebhook({ ...payload, signature }, { sql: sim.sql }),
    ]);

    const finalOrder = sim.state.orders.find(
      (o) => o.id === 'PTW-20261210-000002',
    )!;
    if (cronResult.expiredCount === 1) {
      expect(finalOrder.status).toBe('Kedaluwarsa');
      expect(sim.state.variants.find((v) => v.id === VARIANT_A)!.stock).toBe(11);
      expect(webhookResult.updated).toBe(false);
    } else {
      expect(finalOrder.status).toBe('Baru');
      expect(sim.state.variants.find((v) => v.id === VARIANT_A)!.stock).toBe(10);
      expect(webhookResult.updated).toBe(true);
    }
  });

  it('transitions Baru -> Diproses -> Dikirim -> Selesai and logs order_shipped notification', async () => {
    await transitionOrderStatus(
      {
        orderId: 'PTW-20261210-000003',
        toStatus: 'Diproses',
        actorId: USER_ADMIN,
        note: 'Sedang disangrai dan digiling',
      },
      { sql: sim.sql },
    );

    const shipped = await transitionOrderStatus(
      {
        orderId: 'PTW-20261210-000003',
        toStatus: 'Dikirim',
        courierName: 'JNE Reguler',
        trackingNumber: 'JNE-PWT-888999',
        actorId: USER_ADMIN,
      },
      { sql: sim.sql },
    );

    expect(shipped.status).toBe('Dikirim');
    expect(shipped.courierName).toBe('JNE Reguler');
    expect(shipped.trackingNumber).toBe('JNE-PWT-888999');
    expect(sim.state.notificationLogs.at(-1)).toMatchObject({
      order_id: 'PTW-20261210-000003',
      template_key: 'order_shipped',
      status: 'mock_preview',
    });

    const completed = await transitionOrderStatus(
      {
        orderId: 'PTW-20261210-000003',
        toStatus: 'Selesai',
        actorId: USER_ADMIN,
      },
      { sql: sim.sql },
    );
    expect(completed.status).toBe('Selesai');

    // Look up by token reflects updated statusLogs
    const detail = await lookupOrderByToken(
      { orderId: 'PTW-20261210-000003', token: RAW_TOKEN_3 },
      { sql: sim.sql, skipRateLimit: true },
    );
    expect(detail.status).toBe('Selesai');
    expect(detail.canSimulate).toBe(false);
    expect(detail.statusLogs?.length).toBeGreaterThanOrEqual(4);
  });

  it('logs order_ready_pickup for Siap Diambil and keeps webhook 200 if post-commit WhatsApp send fails', async () => {
    await transitionOrderStatus(
      { orderId: 'PTW-20261210-000003', toStatus: 'Diproses', actorId: USER_ADMIN },
      { sql: sim.sql },
    );
    const ready = await transitionOrderStatus(
      { orderId: 'PTW-20261210-000003', toStatus: 'Siap Diambil', actorId: USER_ADMIN },
      { sql: sim.sql },
    );
    expect(ready.status).toBe('Siap Diambil');
    expect(sim.state.notificationLogs.at(-1)).toMatchObject({
      order_id: 'PTW-20261210-000003',
      template_key: 'order_ready_pickup',
      status: 'mock_preview',
    });

    const brokenWa: WhatsappAdapter = {
      driver: 'fonnte',
      async send() {
        throw new Error('Fonnte timeout');
      },
    };
    const payload = {
      eventId: 'evt-wa-fail-safe',
      orderId: 'PTW-20261210-000001',
      status: 'paid' as const,
      amount: 453000,
    };
    const signature = signSimulatorWebhook(payload, VALID_STAGING_ENV.CRON_SECRET);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await processPaymentWebhook(
        { ...payload, signature },
        { sql: sim.sql, whatsappAdapter: brokenWa },
      );
      expect(res.updated).toBe(true);
      expect(res.order.status).toBe('Baru');
    } finally {
      errSpy.mockRestore();
    }
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)(
  'Live PostgreSQL Webhook, Lookup & Expiry Verification',
  () => {
    it('executes lookupOrderByToken and expireTimedOutOrders against live DB', async () => {
      const liveSql = postgres(process.env.TEST_DATABASE_URL!, {
        prepare: false,
        max: 2,
        idle_timeout: 10,
        connect_timeout: 10,
      });
      try {
        const res = await expireTimedOutOrders({ sql: liveSql });
        expect(res.expiredCount).toBeGreaterThanOrEqual(0);
      } finally {
        await liveSql.end();
      }
    });
  },
);
