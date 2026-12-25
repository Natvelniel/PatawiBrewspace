import crypto from 'node:crypto';
import postgres from 'postgres';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaymentAdapter } from '@/lib/adapters/payment';
import { resetMemoryRateLimiter } from '@/lib/adapters/ratelimit';
import type { RateLimiter } from '@/lib/adapters/ratelimit';
import type { TurnstileVerificationResult } from '@/lib/adapters/turnstile';
import type { CheckoutInput } from '@/lib/types/domain';

const { getSqlMock } = vi.hoisted(() => ({
  getSqlMock: vi.fn(),
}));

vi.mock('@/lib/db/client', () => ({
  getSql: getSqlMock,
}));

import { GET as getCatalogRoute } from '@/app/api/catalog/route';
import { POST as postOrdersRoute } from '@/app/api/orders/route';
import { POST as postShippingQuoteRoute } from '@/app/api/shipping/quote/route';
import { getPublicCatalog } from '@/lib/services/catalog';
import { buildMidtransItems, CheckoutError, placeOrderAtomic } from '@/lib/services/checkout';
import { calculateShippingQuote } from '@/lib/services/shipping';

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
  CRON_SECRET: 'staging-cron-secret-value-for-hmac',
};

const VARIANT_FIJNE_200 = '11111111-1111-4111-8111-000000000001';
const VARIANT_MAZZEL_200 = '11111111-1111-4111-8111-000000000004';
const VARIANT_INACTIVE = '11111111-1111-4111-8111-000000000099';
const VARIANT_DELETED_PRODUCT = '11111111-1111-4111-8111-000000000098';
const USER_PENDING = '99999999-9999-4999-8999-999999999901';
const USER_ACTIVE = '99999999-9999-4999-8999-999999999902';

interface SimCategory {
  id: string;
  name: string;
  default_image_url: string | null;
  sort_order: number;
  is_active: boolean;
}

interface SimRoastLevel {
  id: string;
  name: string;
  default_image_url: string | null;
  sort_order: number;
  is_active: boolean;
}

interface SimProduct {
  id: string;
  category_id: string | null;
  roast_id: string | null;
  name: string;
  description: string;
  tasting_notes: string;
  image_url: string;
  is_active: boolean;
  deleted_at: string | null;
  version: number;
}

interface SimVariant {
  id: string;
  product_id: string;
  sku: string;
  size_grams: number;
  weight_grams: number;
  price_regular: number;
  price_member: number;
  stock: number;
  is_active: boolean;
  version: number;
}

interface SimUserProfile {
  id: string;
  email: string;
  full_name: string;
  role: 'customer' | 'admin' | 'owner';
  member_status: 'none' | 'pending' | 'active' | 'suspended';
  member_tier: string;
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

interface SimState {
  categories: SimCategory[];
  roastLevels: SimRoastLevel[];
  products: SimProduct[];
  variants: SimVariant[];
  storeSettings: Map<string, unknown>;
  userProfiles: SimUserProfile[];
  orders: SimOrder[];
  orderItems: SimOrderItem[];
  stockMovements: SimStockMovement[];
  orderStatusLogs: SimOrderStatusLog[];
}

function createSeededState(): SimState {
  return {
    categories: [
      { id: 'arabica', name: 'Arabica', default_image_url: '/img/fijne.svg', sort_order: 1, is_active: true },
      { id: 'blend', name: 'House Blend', default_image_url: '/img/mazzel.svg', sort_order: 2, is_active: true },
      { id: 'archived', name: 'Arsip', default_image_url: null, sort_order: 99, is_active: false },
    ],
    roastLevels: [
      { id: 'medium', name: 'Medium', default_image_url: '/img/placeholder-bean.svg', sort_order: 2, is_active: true },
      { id: 'dark', name: 'Dark', default_image_url: '/img/placeholder-bean.svg', sort_order: 3, is_active: true },
      { id: 'legacy', name: 'Legacy', default_image_url: null, sort_order: 9, is_active: false },
    ],
    products: [
      {
        id: 'fijne-arabica',
        category_id: 'arabica',
        roast_id: 'medium',
        name: 'Fijne Arabica',
        description: 'Single origin Jawa Tengah sangrai medium.',
        tasting_notes: 'Karamel manis, aprikot',
        image_url: '/img/fijne.svg',
        is_active: true,
        deleted_at: null,
        version: 1,
      },
      {
        id: 'mazzel-blend',
        category_id: 'blend',
        roast_id: 'dark',
        name: 'Mazzel Blend',
        description: 'House blend andalan Patawi.',
        tasting_notes: 'Cokelat hitam, gula aren',
        image_url: '/img/mazzel.svg',
        is_active: true,
        deleted_at: null,
        version: 1,
      },
      {
        id: 'deleted-kopi',
        category_id: 'arabica',
        roast_id: 'medium',
        name: 'Deleted Kopi',
        description: 'Soft deleted product.',
        tasting_notes: '',
        image_url: '/img/placeholder-bean.svg',
        is_active: true,
        deleted_at: '2026-12-01T00:00:00.000Z',
        version: 1,
      },
    ],
    variants: [
      {
        id: VARIANT_FIJNE_200,
        product_id: 'fijne-arabica',
        sku: 'PTW-FIJ-200',
        size_grams: 200,
        weight_grams: 240,
        price_regular: 85000,
        price_member: 72000,
        stock: 20,
        is_active: true,
        version: 1,
      },
      {
        id: VARIANT_MAZZEL_200,
        product_id: 'mazzel-blend',
        sku: 'PTW-MAZ-200',
        size_grams: 200,
        weight_grams: 240,
        price_regular: 78000,
        price_member: 66000,
        stock: 5,
        is_active: true,
        version: 1,
      },
      {
        id: VARIANT_INACTIVE,
        product_id: 'fijne-arabica',
        sku: 'PTW-FIJ-999',
        size_grams: 999,
        weight_grams: 1050,
        price_regular: 350000,
        price_member: 300000,
        stock: 10,
        is_active: false,
        version: 1,
      },
      {
        id: VARIANT_DELETED_PRODUCT,
        product_id: 'deleted-kopi',
        sku: 'PTW-DEL-200',
        size_grams: 200,
        weight_grams: 240,
        price_regular: 70000,
        price_member: 60000,
        stock: 10,
        is_active: true,
        version: 1,
      },
    ],
    storeSettings: new Map<string, unknown>([
      [
        'store_status',
        {
          is_open: true,
          closed_message: 'Roastery sedang tutup sementara untuk proses sangrai.',
        },
      ],
      [
        'shipping_config',
        {
          origin_city: 'Purwokerto Utara, Banyumas',
          methods: {
            self_pickup: {
              enabled: true,
              label: 'Self Pick-up di Roastery',
              flat_fee: 0,
              address: 'Jl. HR Bunyamin, Purwokerto Utara, Banyumas',
            },
            in_house: {
              enabled: true,
              label: 'Kurir In-House Purwokerto',
              flat_fee: 10000,
              areas: ['53111', '53112', '53113', '53114', '53115', '53116', 'purwokerto'],
            },
            expedition: {
              enabled: true,
              label: 'Ekspedisi (JNE / J&T / SiCepat)',
              base_per_kg: 12000,
              area_rates_per_kg: {
                banyumas: 10000,
                jateng: 14000,
                jawa: 18000,
                luar_jawa: 32000,
              },
            },
          },
        },
      ],
      [
        'payment_config',
        {
          allow_cod_pickup: true,
          payment_expiry_minutes: 30,
        },
      ],
    ]),
    userProfiles: [
      {
        id: USER_PENDING,
        email: 'pending@patawi.local',
        full_name: 'Kafe Menunggu',
        role: 'customer',
        member_status: 'pending',
        member_tier: 'regular',
      },
      {
        id: USER_ACTIVE,
        email: 'member@patawi.local',
        full_name: 'Kafe Aktif',
        role: 'customer',
        member_status: 'active',
        member_tier: 'b2b',
      },
    ],
    orders: [],
    orderItems: [],
    stockMovements: [],
    orderStatusLogs: [],
  };
}

/**
 * In-memory PostgreSQL transaction simulator implementing READ COMMITTED semantics,
 * ordered row locks (SELECT ... ORDER BY id FOR UPDATE), UNIQUE constraint checks,
 * and automatic rollback on thrown errors.
 */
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

  interface TxContext {
    txId: number | null;
    stagedOrders: Map<string, SimOrder>;
    stagedOrderItems: SimOrderItem[];
    stagedStockMovements: SimStockMovement[];
    stagedStatusLogs: SimOrderStatusLog[];
    stagedVariants: Map<string, SimVariant>;
  }

  function buildTagRunner(tx: TxContext | null) {
    return async function runSql<T = Record<string, unknown>[]>(
      strings: TemplateStringsArray,
      ...values: unknown[]
    ): Promise<T> {
      // Yield a microtask so concurrent Promise.all transactions overlap realistically.
      await Promise.resolve();
      const query = strings.join(' ').replace(/\s+/g, ' ').trim();
      const upper = query.toUpperCase();

      const getVariants = () => {
        if (!tx) return committed.variants;
        return committed.variants.map((v) => tx.stagedVariants.get(v.id) ?? v);
      };

      const getOrders = () => {
        if (!tx) return committed.orders;
        const merged = new Map<string, SimOrder>();
        for (const o of committed.orders) merged.set(o.id, o);
        for (const [id, o] of tx.stagedOrders) merged.set(id, o);
        return Array.from(merged.values());
      };

      if (upper.includes('FROM PUBLIC.CATEGORIES')) {
        const rows = committed.categories
          .filter((c) => c.is_active)
          .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
          .map((c) => ({ ...c }));
        return rows as unknown as T;
      }

      if (upper.includes('FROM PUBLIC.ROAST_LEVELS')) {
        const rows = committed.roastLevels
          .filter((r) => r.is_active)
          .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
          .map((r) => ({ ...r }));
        return rows as unknown as T;
      }

      if (upper.includes('FROM PUBLIC.PRODUCTS') && !upper.includes('JOIN PUBLIC.PRODUCTS')) {
        if (upper.includes('ANY(')) {
          const ids = values[0] as string[];
          const rows = committed.products
            .filter((p) => ids.includes(p.id))
            .map((p) => ({
              id: p.id,
              name: p.name,
              is_active: p.is_active,
              deleted_at: p.deleted_at,
            }));
          return rows as unknown as T;
        }
        const rows = committed.products
          .filter((p) => p.is_active && p.deleted_at === null)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((p) => ({ ...p }));
        return rows as unknown as T;
      }

      if (upper.includes('FROM PUBLIC.PRODUCT_VARIANTS')) {
        if (upper.includes('FOR UPDATE')) {
          const requestedIds = values[0] as string[];
          const matchingIds = committed.variants
            .filter((v) => requestedIds.includes(v.id) && v.is_active)
            .map((v) => v.id)
            .sort();

          if (tx && tx.txId !== null) {
            for (const id of matchingIds) {
              await acquireRowLock(tx.txId, `product_variants:${id}`);
            }
          }

          // Re-read committed state after lock acquisition (READ COMMITTED semantics).
          const lockedRows = getVariants()
            .filter((v) => requestedIds.includes(v.id) && v.is_active)
            .sort((a, b) => a.id.localeCompare(b.id))
            .map((v) => ({ ...v }));
          return lockedRows as unknown as T;
        }

        if (upper.includes('JOIN PUBLIC.PRODUCTS') && upper.includes('ANY(')) {
          const ids = values[0] as string[];
          const rows = getVariants()
            .filter((v) => ids.includes(v.id))
            .map((v) => {
              const p = committed.products.find((prod) => prod.id === v.product_id);
              return {
                id: v.id,
                weight_grams: v.weight_grams,
                is_active: v.is_active,
                product_is_active: p?.is_active ?? false,
                product_deleted_at: p?.deleted_at ?? null,
              };
            });
          return rows as unknown as T;
        }

        const rows = getVariants()
          .filter((v) => {
            if (!v.is_active) return false;
            const p = committed.products.find((prod) => prod.id === v.product_id);
            return Boolean(p && p.is_active && p.deleted_at === null);
          })
          .sort((a, b) => a.size_grams - b.size_grams || a.sku.localeCompare(b.sku))
          .map((v) => ({ ...v }));
        return rows as unknown as T;
      }

      if (upper.includes('FROM PUBLIC.STORE_SETTINGS')) {
        if (upper.includes("KEY = 'SHIPPING_CONFIG'")) {
          const val = committed.storeSettings.get('shipping_config');
          return (val ? [{ value: structuredClone(val) }] : []) as unknown as T;
        }
        const rows: Array<{ key: string; value: unknown }> = [];
        for (const key of ['store_status', 'shipping_config', 'payment_config']) {
          if (query.includes(`'${key}'`) && committed.storeSettings.has(key)) {
            rows.push({
              key,
              value: structuredClone(committed.storeSettings.get(key)),
            });
          }
        }
        return rows as unknown as T;
      }

      if (upper.includes('FROM PUBLIC.USER_PROFILES')) {
        const userId = values[0] as string;
        const found = committed.userProfiles.find((u) => u.id === userId);
        return (found ? [{ member_status: found.member_status }] : []) as unknown as T;
      }

      if (upper.includes('FROM PUBLIC.ORDERS') && upper.includes('IDEMPOTENCY_KEY')) {
        const key = values[0] as string;
        const found = getOrders().find((o) => o.idempotency_key === key);
        return (found ? [{ ...found }] : []) as unknown as T;
      }

      if (upper.includes('FROM PUBLIC.ORDER_ITEMS')) {
        const orderId = values[0] as string;
        const items = committed.orderItems
          .filter((oi) => oi.order_id === orderId)
          .map((oi) => ({ ...oi }));
        return items as unknown as T;
      }

      if (upper.startsWith('UPDATE PUBLIC.PRODUCT_VARIANTS')) {
        const qty = Number(values[0]);
        const variantId = String(values[1]);
        const current = getVariants().find((v) => v.id === variantId);
        if (!current) return [] as unknown as T;
        if (upper.includes('STOCK +')) {
          const updated: SimVariant = { ...current, stock: current.stock + qty };
          if (tx) {
            tx.stagedVariants.set(variantId, updated);
          } else {
            const idx = committed.variants.findIndex((v) => v.id === variantId);
            committed.variants[idx] = updated;
          }
          return [{ id: updated.id, stock: updated.stock }] as unknown as T;
        }
        if (current.stock < qty) {
          return [] as unknown as T;
        }
        const updated: SimVariant = { ...current, stock: current.stock - qty };
        if (tx) {
          tx.stagedVariants.set(variantId, updated);
        } else {
          const idx = committed.variants.findIndex((v) => v.id === variantId);
          committed.variants[idx] = updated;
        }
        return [{ id: updated.id, stock: updated.stock }] as unknown as T;
      }

      if (upper.startsWith('INSERT INTO PUBLIC.ORDERS')) {
        const [
          id,
          userId,
          tokenHash,
          idempotencyKey,
          customerName,
          customerWa,
          shippingMethod,
          shippingAddress,
          shippingAreaCode,
          isMemberPricing,
          subtotal,
          shippingCost,
          discountTotal,
          grandTotal,
          status,
          paymentStatus,
          paymentProvider,
          expiresAt,
          note,
        ] = values;

        const conflict = getOrders().find(
          (o) => o.idempotency_key === String(idempotencyKey),
        );
        if (conflict) {
          const err = new Error('duplicate key value violates unique constraint') as Error & {
            code: string;
          };
          err.code = '23505';
          throw err;
        }

        const nowIso = new Date().toISOString();
        const order: SimOrder = {
          id: String(id),
          user_id: userId ? String(userId) : null,
          token_hash: String(tokenHash),
          idempotency_key: String(idempotencyKey),
          customer_name: String(customerName),
          customer_wa: String(customerWa),
          shipping_method: String(shippingMethod),
          shipping_address: String(shippingAddress),
          shipping_area_code: shippingAreaCode ? String(shippingAreaCode) : null,
          courier_name: null,
          tracking_number: null,
          is_member_pricing: Boolean(isMemberPricing),
          subtotal: Number(subtotal),
          shipping_cost: Number(shippingCost),
          discount_total: Number(discountTotal),
          grand_total: Number(grandTotal),
          status: String(status),
          payment_status: String(paymentStatus),
          payment_provider: paymentProvider ? String(paymentProvider) : null,
          payment_ref: null,
          payment_url: null,
          expires_at: expiresAt ? String(expiresAt) : null,
          paid_at: null,
          note: String(note ?? ''),
          cancel_reason: null,
          created_at: nowIso,
          updated_at: nowIso,
        };

        if (tx) {
          tx.stagedOrders.set(order.id, order);
        } else {
          committed.orders.push(order);
        }
        return [{ ...order }] as unknown as T;
      }

      if (upper.startsWith('INSERT INTO PUBLIC.ORDER_ITEMS')) {
        const [
          orderId,
          productIds,
          variantIds,
          productNames,
          sizeGrams,
          grindProfiles,
          qtys,
          unitPrices,
          lineTotals,
        ] = values as [
          string,
          string[],
          string[],
          string[],
          number[],
          string[],
          number[],
          number[],
          number[],
        ];
        const inserted: SimOrderItem[] = [];
        for (let i = 0; i < productIds.length; i++) {
          const item: SimOrderItem = {
            id: crypto.randomUUID(),
            order_id: orderId,
            product_id: productIds[i],
            variant_id: variantIds[i],
            product_name_snapshot: productNames[i],
            size_grams_snapshot: sizeGrams[i],
            grind_profile: grindProfiles[i],
            qty: qtys[i],
            unit_price: unitPrices[i],
            line_total: lineTotals[i],
          };
          inserted.push(item);
          if (tx) tx.stagedOrderItems.push(item);
          else committed.orderItems.push(item);
        }
        return inserted as unknown as T;
      }

      if (upper.startsWith('INSERT INTO PUBLIC.STOCK_MOVEMENTS')) {
        const [orderId, note, actorId, variantIds, deltas, balancesAfter] =
          values as [
            string,
            string,
            string | null,
            string[],
            number[],
            number[],
          ];
        const nowIso = new Date().toISOString();
        const inserted: SimStockMovement[] = [];
        for (let i = 0; i < variantIds.length; i++) {
          const row: SimStockMovement = {
            id: crypto.randomUUID(),
            variant_id: variantIds[i],
            order_id: orderId,
            delta: deltas[i],
            balance_after: balancesAfter[i],
            reason: 'order_reserve',
            note,
            actor_id: actorId,
            created_at: nowIso,
          };
          inserted.push(row);
          if (tx) tx.stagedStockMovements.push(row);
          else committed.stockMovements.push(row);
        }
        return inserted as unknown as T;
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

      if (upper.startsWith('UPDATE PUBLIC.ORDERS')) {
        if (upper.includes("SET STATUS = 'DIBATALKAN'")) {
          const [releasedKey, orderId] = values;
          const idx = committed.orders.findIndex((o) => o.id === String(orderId));
          if (idx === -1 || committed.orders[idx].status !== 'Menunggu Pembayaran') {
            return [] as unknown as T;
          }
          committed.orders[idx] = {
            ...committed.orders[idx],
            status: 'Dibatalkan',
            payment_status: 'failed',
            cancel_reason: 'Gagal membuat tautan pembayaran',
            idempotency_key: String(releasedKey),
            updated_at: new Date().toISOString(),
          };
          return [{ id: committed.orders[idx].id, voucher_code: null }] as unknown as T;
        }
        const [paymentProvider, paymentRef, paymentUrl, , orderId] = values;
        const idx = committed.orders.findIndex((o) => o.id === String(orderId));
        if (idx === -1) return [] as unknown as T;
        committed.orders[idx] = {
          ...committed.orders[idx],
          payment_provider: String(paymentProvider),
          payment_ref: String(paymentRef),
          payment_url: String(paymentUrl),
          updated_at: new Date().toISOString(),
        };
        return [{ ...committed.orders[idx] }] as unknown as T;
      }

      throw new Error(`Unsupported query in simulator: ${query}`);
    };
  }

  function attachArrayHelper<T extends object>(runner: T): T & { array: <V>(xs: V[]) => V[] } {
    return Object.assign(runner, {
      array: <V,>(xs: V[]) => xs,
    });
  }

  const rootSql = Object.assign(attachArrayHelper(buildTagRunner(null)), {
    async begin<T>(cb: (txSql: postgres.TransactionSql) => Promise<T>): Promise<T> {
      const txId = nextTxId++;
      const txCtx: TxContext = {
        txId,
        stagedOrders: new Map(),
        stagedOrderItems: [],
        stagedStockMovements: [],
        stagedStatusLogs: [],
        stagedVariants: new Map(),
      };
      const txRunner = attachArrayHelper(
        buildTagRunner(txCtx),
      ) as unknown as postgres.TransactionSql;
      try {
        const result = await cb(txRunner);
        for (const [variantId, updated] of txCtx.stagedVariants.entries()) {
          const idx = committed.variants.findIndex((v) => v.id === variantId);
          if (idx !== -1) committed.variants[idx] = updated;
        }
        for (const order of txCtx.stagedOrders.values()) {
          committed.orders.push(order);
        }
        committed.orderItems.push(...txCtx.stagedOrderItems);
        committed.stockMovements.push(...txCtx.stagedStockMovements);
        committed.orderStatusLogs.push(...txCtx.stagedStatusLogs);
        return result;
      } finally {
        releaseLocksForTx(txId);
      }
    },
  });

  return {
    sql: rootSql as unknown as postgres.Sql,
    state: committed,
  };
}

function makeBaseCheckoutInput(
  overrides?: Partial<CheckoutInput>,
): CheckoutInput {
  return {
    customerName: 'Budi Santoso',
    customerWa: '6281234567890',
    shippingMethod: 'self_pickup',
    shippingAddress: '',
    shippingAreaCode: '',
    paymentMode: 'online',
    note: '',
    turnstileToken: '',
    items: [
      {
        variantId: VARIANT_FIJNE_200,
        grindProfile: 'Biji Utuh',
        qty: 1,
      },
    ],
    ...overrides,
  };
}

function makeFakePaymentAdapter(
  override?: Partial<PaymentAdapter>,
): PaymentAdapter & { calls: number } {
  const adapter = {
    driver: 'simulator' as const,
    calls: 0,
    async createPayment(input: {
      orderId: string;
      orderAccessToken: string;
    }) {
      adapter.calls += 1;
      return {
        provider: 'simulator' as const,
        paymentRef: `SIM-${input.orderId}`,
        paymentUrl: `https://patawi-beta.vercel.app/orders/${input.orderId}?token=${input.orderAccessToken}`,
      };
    },
    verifyWebhook() {
      throw new Error('not used in checkout test');
    },
    ...override,
  };
  return adapter;
}

const allowAllRateLimiter: RateLimiter = {
  driver: 'memory',
  async check(input) {
    return {
      allowed: true,
      limit: input.limit,
      remaining: input.limit - 1,
      resetAt: Date.now() + input.windowMs,
      retryAfterSeconds: 0,
    };
  },
};

const passTurnstile = async (): Promise<TurnstileVerificationResult> => ({
  success: true,
  bypassed: true,
});

describe('Catalog, Shipping Quote & Atomic Checkout Integration', () => {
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

  it('1. BUG-01 Regression: multi-grind cart reduces variant stock by aggregate qty and logs 2 order_items + 1 stock_movement', async () => {
    const paymentAdapter = makeFakePaymentAdapter();
    const res = await placeOrderAtomic(
      makeBaseCheckoutInput({
        items: [
          { variantId: VARIANT_FIJNE_200, grindProfile: 'Biji Utuh', qty: 1 },
          { variantId: VARIANT_FIJNE_200, grindProfile: 'Giling Halus', qty: 1 },
        ],
      }),
      null,
      {
        idempotencyKey: 'idem-bug01-0001',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      },
    );

    expect(res.replayed).toBe(false);
    expect(res.orderId).toMatch(/^PTW-\d{8}-[A-Z0-9]{6}$/);
    expect(res.token).toMatch(/^[a-f0-9]{48}$/);
    expect(res.order.subtotal).toBe(170000);
    expect(res.order.shippingCost).toBe(0);
    expect(res.order.grandTotal).toBe(170000);
    expect(res.order.status).toBe('Menunggu Pembayaran');
    expect(res.order.paymentStatus).toBe('unpaid');
    expect(res.order.items).toHaveLength(2);
    expect(res.order.items.map((i) => i.grindProfile)).toEqual([
      'Biji Utuh',
      'Giling Halus',
    ]);

    const variant = sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!;
    expect(variant.stock).toBe(18);

    expect(sim.state.orders).toHaveLength(1);
    const expectedHash = crypto
      .createHash('sha256')
      .update(res.token!)
      .digest('hex');
    expect(sim.state.orders[0].token_hash).toBe(expectedHash);

    expect(sim.state.orderItems).toHaveLength(2);
    expect(sim.state.stockMovements).toHaveLength(1);
    expect(sim.state.stockMovements[0]).toMatchObject({
      variant_id: VARIANT_FIJNE_200,
      order_id: res.orderId,
      delta: -2,
      balance_after: 18,
      reason: 'order_reserve',
    });
    expect(sim.state.orderStatusLogs).toHaveLength(1);
    expect(paymentAdapter.calls).toBe(1);
    expect(sim.state.orders[0].payment_url).toContain(res.token!);
  });

  it('2. Aggregate Stock Guard: qty 3 + qty 3 on stock=5 rolls back completely with 409 Stok tidak cukup', async () => {
    const paymentAdapter = makeFakePaymentAdapter();

    await expect(
      placeOrderAtomic(
        makeBaseCheckoutInput({
          items: [
            { variantId: VARIANT_FIJNE_200, grindProfile: 'Biji Utuh', qty: 1 },
            { variantId: VARIANT_MAZZEL_200, grindProfile: 'Biji Utuh', qty: 3 },
            { variantId: VARIANT_MAZZEL_200, grindProfile: 'Giling Halus', qty: 3 },
          ],
        }),
        null,
        {
          idempotencyKey: 'idem-stock-overflow-1',
          sql: sim.sql,
          paymentAdapter,
          rateLimiter: allowAllRateLimiter,
          turnstileVerifier: passTurnstile,
        },
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringMatching(/Stok tidak cukup/i),
    });

    // Multi-variant failure must roll back Fijne stock as well as Mazzel.
    expect(
      sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock,
    ).toBe(20);
    expect(
      sim.state.variants.find((v) => v.id === VARIANT_MAZZEL_200)!.stock,
    ).toBe(5);
    expect(sim.state.orders).toHaveLength(0);
    expect(sim.state.orderItems).toHaveLength(0);
    expect(sim.state.stockMovements).toHaveLength(0);
    expect(paymentAdapter.calls).toBe(0);
  });

  it('3. Idempotency: identical Idempotency-Key returns same orderId and decrements stock only once', async () => {
    const reqInit = () =>
      new Request('http://localhost/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': 'idem-double-tap-001',
          'x-forwarded-for': '203.0.113.10',
        },
        body: JSON.stringify(makeBaseCheckoutInput()),
      });

    const firstRes = await postOrdersRoute(reqInit());
    expect(firstRes.status).toBe(201);
    const firstBody = await firstRes.json();
    expect(firstBody.orderId).toMatch(/^PTW-/);
    expect(firstBody.replayed).toBe(false);
    expect(firstBody.token).toBeTruthy();

    const secondRes = await postOrdersRoute(reqInit());
    expect(secondRes.status).toBe(200);
    const secondBody = await secondRes.json();
    expect(secondBody.orderId).toBe(firstBody.orderId);
    expect(secondBody.replayed).toBe(true);
    expect(secondBody.token).toBeNull();

    expect(
      sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock,
    ).toBe(19);
    expect(sim.state.orders).toHaveLength(1);
    expect(sim.state.stockMovements).toHaveLength(1);

    const missingKeyRes = await postOrdersRoute(
      new Request('http://localhost/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(makeBaseCheckoutInput()),
      }),
    );
    expect(missingKeyRes.status).toBe(400);
  });

  it('4. BUG-03 Member Guard: pending/unconfirmed users pay Regular price, active confirmed member pays price_member', async () => {
    const paymentAdapter = makeFakePaymentAdapter();

    const pendingRes = await placeOrderAtomic(
      makeBaseCheckoutInput(),
      { userId: USER_PENDING, emailConfirmed: true },
      {
        idempotencyKey: 'idem-member-pending',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      },
    );
    expect(pendingRes.order.isMemberPricing).toBe(false);
    expect(pendingRes.order.items[0].unitPrice).toBe(85000);
    expect(pendingRes.order.subtotal).toBe(85000);

    const unconfirmedRes = await placeOrderAtomic(
      makeBaseCheckoutInput(),
      { userId: USER_ACTIVE, emailConfirmed: false },
      {
        idempotencyKey: 'idem-member-unconfirmed',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      },
    );
    expect(unconfirmedRes.order.isMemberPricing).toBe(false);
    expect(unconfirmedRes.order.items[0].unitPrice).toBe(85000);

    const activeRes = await placeOrderAtomic(
      makeBaseCheckoutInput(),
      { userId: USER_ACTIVE, emailConfirmed: true },
      {
        idempotencyKey: 'idem-member-active',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      },
    );
    expect(activeRes.order.isMemberPricing).toBe(true);
    expect(activeRes.order.items[0].unitPrice).toBe(72000);
    expect(activeRes.order.subtotal).toBe(72000);

    const pendingCatalog = await getPublicCatalog({
      sql: sim.sql,
      actor: { userId: USER_PENDING, emailConfirmed: true },
    });
    expect(pendingCatalog.isMemberActive).toBe(false);

    const activeCatalog = await getPublicCatalog({
      sql: sim.sql,
      actor: { userId: USER_ACTIVE, emailConfirmed: true },
    });
    expect(activeCatalog.isMemberActive).toBe(true);
  });

  it('5. Fail-Closed Store Status: closed or missing store_status rejects POST /api/orders with 409 and closed_message', async () => {
    const customClosedMsg = 'Roastery tutup hari ini untuk maintenance mesin sangrai.';
    sim.state.storeSettings.set('store_status', {
      is_open: false,
      closed_message: customClosedMsg,
    });

    const closedRes = await postOrdersRoute(
      new Request('http://localhost/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': 'idem-store-closed-1',
        },
        body: JSON.stringify(makeBaseCheckoutInput()),
      }),
    );

    expect(closedRes.status).toBe(409);
    const closedBody = await closedRes.json();
    expect(closedBody.error).toBe(customClosedMsg);
    expect(sim.state.orders).toHaveLength(0);

    sim.state.storeSettings.delete('store_status');
    const missingRes = await postOrdersRoute(
      new Request('http://localhost/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': 'idem-store-missing-1',
        },
        body: JSON.stringify(makeBaseCheckoutInput()),
      }),
    );
    expect(missingRes.status).toBe(409);

    const catalogWhenMissing = await getPublicCatalog({ sql: sim.sql });
    expect(catalogWhenMissing.storeStatus.is_open).toBe(false);
  });

  it('6. Concurrent Checkout Race: Promise.all on stock=1 yields 1 success and 1 409 without negative stock or deadlock', async () => {
    const fijne = sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!;
    fijne.stock = 1;
    const paymentAdapter = makeFakePaymentAdapter();

    const results = await Promise.allSettled([
      placeOrderAtomic(makeBaseCheckoutInput(), null, {
        idempotencyKey: 'idem-race-tx-1',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      }),
      placeOrderAtomic(makeBaseCheckoutInput(), null, {
        idempotencyKey: 'idem-race-tx-2',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(CheckoutError);
    expect(rejected[0].reason).toMatchObject({
      statusCode: 409,
      message: expect.stringMatching(/Stok tidak cukup/i),
    });
    expect(
      sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock,
    ).toBe(0);
    expect(sim.state.orders).toHaveLength(1);
    expect(sim.state.stockMovements).toHaveLength(1);

    // Verify reversed cart item ordering across two variants does not deadlock.
    sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock = 2;
    sim.state.variants.find((v) => v.id === VARIANT_MAZZEL_200)!.stock = 2;

    const multiOrderRace = await Promise.all([
      placeOrderAtomic(
        makeBaseCheckoutInput({
          items: [
            { variantId: VARIANT_MAZZEL_200, grindProfile: 'Biji Utuh', qty: 1 },
            { variantId: VARIANT_FIJNE_200, grindProfile: 'Biji Utuh', qty: 1 },
          ],
        }),
        null,
        {
          idempotencyKey: 'idem-order-lock-a',
          sql: sim.sql,
          paymentAdapter,
          rateLimiter: allowAllRateLimiter,
          turnstileVerifier: passTurnstile,
        },
      ),
      placeOrderAtomic(
        makeBaseCheckoutInput({
          items: [
            { variantId: VARIANT_FIJNE_200, grindProfile: 'Giling Halus', qty: 1 },
            { variantId: VARIANT_MAZZEL_200, grindProfile: 'Giling Halus', qty: 1 },
          ],
        }),
        null,
        {
          idempotencyKey: 'idem-order-lock-b',
          sql: sim.sql,
          paymentAdapter,
          rateLimiter: allowAllRateLimiter,
          turnstileVerifier: passTurnstile,
        },
      ),
    ]);

    expect(multiOrderRace).toHaveLength(2);
    expect(
      sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock,
    ).toBe(0);
    expect(
      sim.state.variants.find((v) => v.id === VARIANT_MAZZEL_200)!.stock,
    ).toBe(0);

    // Concurrent calls sharing the same Idempotency-Key resolve to one order and one stock deduction.
    sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock = 5;
    const [idemA, idemB] = await Promise.all([
      placeOrderAtomic(makeBaseCheckoutInput(), null, {
        idempotencyKey: 'idem-concurrent-same-key',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      }),
      placeOrderAtomic(makeBaseCheckoutInput(), null, {
        idempotencyKey: 'idem-concurrent-same-key',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      }),
    ]);
    expect(idemA.orderId).toBe(idemB.orderId);
    expect([idemA.replayed, idemB.replayed].sort()).toEqual([false, true]);
    expect(
      sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock,
    ).toBe(4);

    // Concurrent double-tap on last unit in stock (stock = 1) replays winning order instead of throwing 409.
    sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock = 1;
    const [lastUnitA, lastUnitB] = await Promise.all([
      placeOrderAtomic(makeBaseCheckoutInput(), null, {
        idempotencyKey: 'idem-last-unit-race',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      }),
      placeOrderAtomic(makeBaseCheckoutInput(), null, {
        idempotencyKey: 'idem-last-unit-race',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      }),
    ]);
    expect(lastUnitA.orderId).toBe(lastUnitB.orderId);
    expect([lastUnitA.replayed, lastUnitB.replayed].sort()).toEqual([
      false,
      true,
    ]);
    expect(
      sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock,
    ).toBe(0);
  });

  it('serves active-only catalog and calculates shipping quotes across self_pickup, in_house, and expedition', async () => {
    const catRes = await getCatalogRoute(
      new Request('http://localhost/api/catalog'),
    );
    expect(catRes.status).toBe(200);
    const catalog = await catRes.json();

    expect(catalog.categories.map((c: { id: string }) => c.id)).toEqual([
      'arabica',
      'blend',
    ]);
    expect(catalog.roastLevels.map((r: { id: string }) => r.id)).toEqual([
      'medium',
      'dark',
    ]);
    expect(catalog.products.map((p: { id: string }) => p.id)).toEqual([
      'fijne-arabica',
      'mazzel-blend',
    ]);
    const fijneProduct = catalog.products.find(
      (p: { id: string }) => p.id === 'fijne-arabica',
    );
    expect(fijneProduct.variants).toHaveLength(1);
    expect(catalog.isMemberActive).toBe(false);

    const quoteInHouse = await calculateShippingQuote(
      {
        items: [{ variantId: VARIANT_FIJNE_200, qty: 2 }],
        shippingMethod: 'in_house',
        shippingAreaCode: '53114',
      },
      { sql: sim.sql },
    );
    expect(quoteInHouse.shippingCost).toBe(10000);
    expect(quoteInHouse.totalWeightGrams).toBe(480);
    expect(quoteInHouse.billableKg).toBe(1);

    // 5 x 240g = 1200g -> ceil(1.2) = 2kg * 14000 (jateng) = 28000
    const quoteExpRes = await postShippingQuoteRoute(
      new Request('http://localhost/api/shipping/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ variantId: VARIANT_FIJNE_200, qty: 5 }],
          shippingMethod: 'expedition',
          shippingAreaCode: 'jateng',
        }),
      }),
    );
    expect(quoteExpRes.status).toBe(200);
    const quoteExp = await quoteExpRes.json();
    expect(quoteExp.totalWeightGrams).toBe(1200);
    expect(quoteExp.billableKg).toBe(2);
    expect(quoteExp.shippingCost).toBe(28000);

    const badAreaRes = await postShippingQuoteRoute(
      new Request('http://localhost/api/shipping/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ variantId: VARIANT_FIJNE_200, qty: 1 }],
          shippingMethod: 'in_house',
          shippingAreaCode: 'jakarta',
        }),
      }),
    );
    expect(badAreaRes.status).toBe(400);
  });

  it('enforces rate limits with Retry-After, Turnstile verification, cod_pickup mode, and clean post-commit payment error handling', async () => {
    // Turnstile failure blocks before DB transaction.
    await expect(
      placeOrderAtomic(makeBaseCheckoutInput({ turnstileToken: 'bad' }), null, {
        idempotencyKey: 'idem-turnstile-fail',
        sql: sim.sql,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: async () => ({
          success: false,
          bypassed: false,
          errorCodes: ['invalid-input-response'],
        }),
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(sim.state.orders).toHaveLength(0);

    // cod_pickup creates Baru order with null expires_at and no paymentAdapter call.
    const paymentAdapter = makeFakePaymentAdapter();
    const codRes = await placeOrderAtomic(
      makeBaseCheckoutInput({ paymentMode: 'cod_pickup' }),
      null,
      {
        idempotencyKey: 'idem-cod-pickup-1',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      },
    );
    expect(codRes.order.status).toBe('Baru');
    expect(codRes.order.expiresAt).toBeNull();
    expect(codRes.order.paymentProvider).toBe('cod_pickup');
    expect(paymentAdapter.calls).toBe(0);

    // Payment gateway failure after commit preserves reservation cleanly and surfaces 502.
    const failingAdapter = makeFakePaymentAdapter({
      async createPayment() {
        throw new Error('Midtrans timeout');
      },
    });
    await expect(
      placeOrderAtomic(makeBaseCheckoutInput(), null, {
        idempotencyKey: 'idem-pay-fail-after-commit',
        sql: sim.sql,
        paymentAdapter: failingAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      }),
    ).rejects.toMatchObject({ statusCode: 502 });
    expect(sim.state.orders).toHaveLength(2);
    expect(sim.state.orders[1].status).toBe('Dibatalkan');
    expect(
      sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock,
    ).toBe(19);

    // Rate limiting returns 429 + Retry-After on quote/orders routes.
    const ipHeaders = {
      'Content-Type': 'application/json',
      'x-forwarded-for': '198.51.100.77',
    };
    let lastQuoteRes: Response | null = null;
    for (let i = 0; i < 65; i++) {
      lastQuoteRes = await postShippingQuoteRoute(
        new Request('http://localhost/api/shipping/quote', {
          method: 'POST',
          headers: ipHeaders,
          body: JSON.stringify({
            items: [{ variantId: VARIANT_FIJNE_200, qty: 1 }],
            shippingMethod: 'self_pickup',
          }),
        }),
      );
      if (lastQuoteRes.status === 429) break;
    }
    expect(lastQuoteRes?.status).toBe(429);
    expect(Number(lastQuoteRes?.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);

    let lastOrderRes: Response | null = null;
    for (let i = 0; i < 25; i++) {
      lastOrderRes = await postOrdersRoute(
        new Request('http://localhost/api/orders', {
          method: 'POST',
          headers: {
            ...ipHeaders,
            'Idempotency-Key': `idem-rl-order-${i}`,
          },
          body: JSON.stringify(makeBaseCheckoutInput()),
        }),
      );
      if (lastOrderRes.status === 429) break;
    }
    expect(lastOrderRes?.status).toBe(429);
    expect(lastOrderRes?.headers.get('cache-control')).toBe('no-store');
    expect(Number(lastOrderRes?.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);

    // POST /api/orders must emit Cache-Control: no-store on 400 and 502 responses (especially 502 with guest token).
    const badIdemRes = await postOrdersRoute(
      new Request('http://localhost/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-real-ip': '198.51.100.88',
        },
        body: JSON.stringify(makeBaseCheckoutInput()),
      }),
    );
    expect(badIdemRes.status).toBe(400);
    expect(badIdemRes.headers.get('cache-control')).toBe('no-store');

    const badPayloadRes = await postOrdersRoute(
      new Request('http://localhost/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-real-ip': '198.51.100.89',
          'Idempotency-Key': 'idem-bad-payload-cache',
        },
        body: JSON.stringify({ customerName: 'A' }),
      }),
    );
    expect(badPayloadRes.status).toBe(400);
    expect(badPayloadRes.headers.get('cache-control')).toBe('no-store');

    sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock = 10;
    process.env.PAYMENT_DRIVER = 'midtrans_sandbox';
    process.env.MIDTRANS_SERVER_KEY = 'SB-Mid-server-test';
    const midtransFailSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('Midtrans timeout'));
    try {
      const postCommit502Res = await postOrdersRoute(
        new Request('http://localhost/api/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-real-ip': '198.51.100.90',
            'Idempotency-Key': 'idem-502-no-store-1',
          },
          body: JSON.stringify(makeBaseCheckoutInput()),
        }),
      );
      expect(postCommit502Res.status).toBe(502);
      expect(postCommit502Res.headers.get('cache-control')).toBe('no-store');
      const body502 = (await postCommit502Res.json()) as {
        orderId?: string;
        token?: string;
      };
      expect(body502.orderId).toBeTruthy();
      expect(body502.token).toBeUndefined();
    } finally {
      midtransFailSpy.mockRestore();
      process.env.PAYMENT_DRIVER = 'simulator';
      delete process.env.MIDTRANS_SERVER_KEY;
    }

    // Rejects inactive variant, soft-deleted product, and disabled cod_pickup.
    await expect(
      placeOrderAtomic(
        makeBaseCheckoutInput({
          items: [
            { variantId: VARIANT_INACTIVE, grindProfile: 'Biji Utuh', qty: 1 },
          ],
        }),
        null,
        {
          idempotencyKey: 'idem-inactive-variant',
          sql: sim.sql,
          rateLimiter: allowAllRateLimiter,
          turnstileVerifier: passTurnstile,
        },
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    await expect(
      placeOrderAtomic(
        makeBaseCheckoutInput({
          items: [
            {
              variantId: VARIANT_DELETED_PRODUCT,
              grindProfile: 'Biji Utuh',
              qty: 1,
            },
          ],
        }),
        null,
        {
          idempotencyKey: 'idem-deleted-product',
          sql: sim.sql,
          rateLimiter: allowAllRateLimiter,
          turnstileVerifier: passTurnstile,
        },
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    sim.state.storeSettings.set('payment_config', {
      allow_cod_pickup: false,
      payment_expiry_minutes: 30,
    });
    await expect(
      placeOrderAtomic(makeBaseCheckoutInput({ paymentMode: 'cod_pickup' }), null, {
        idempotencyKey: 'idem-cod-disabled',
        sql: sim.sql,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('resolves optional Supabase SSR user safely for catalog and checkout without failing on guests', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      // Guest with unrelated cookie does not trigger Supabase Auth HTTP lookup.
      const guestRes = await getCatalogRoute(
        new Request('http://localhost/api/catalog', {
          headers: { cookie: 'cart_session=guest123' },
        }),
      );
      expect(guestRes.status).toBe(200);
      expect((await guestRes.json()).isMemberActive).toBe(false);
      expect(fetchSpy).not.toHaveBeenCalled();

      // Supabase cookie with mocked /auth/v1/user verified response resolves active member.
      const sessionCookie = encodeURIComponent(
        JSON.stringify({
          access_token: 'mock-jwt-token',
          refresh_token: 'mock-refresh-token',
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: USER_ACTIVE, email: 'member@patawi.local' },
        }),
      );

      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: USER_ACTIVE,
            aud: 'authenticated',
            role: 'authenticated',
            email: 'member@patawi.local',
            email_confirmed_at: '2026-12-01T00:00:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const memberCatRes = await getCatalogRoute(
        new Request('http://localhost/api/catalog', {
          headers: { cookie: `sb-proj-auth-token=${sessionCookie}` },
        }),
      );
      expect(memberCatRes.status).toBe(200);
      expect((await memberCatRes.json()).isMemberActive).toBe(true);

      // Network failure during auth lookup degrades gracefully to guest (null actor).
      fetchSpy.mockRejectedValueOnce(new Error('network down'));
      const degradedCatRes = await getCatalogRoute(
        new Request('http://localhost/api/catalog', {
          headers: { cookie: `sb-proj-auth-token=${sessionCookie}` },
        }),
      );
      expect(degradedCatRes.status).toBe(200);
      expect((await degradedCatRes.json()).isMemberActive).toBe(false);
    } finally {
      fetchSpy.mockRestore();
    }

    // Malformed JSON and invalid body return 400 cleanly.
    const badJsonRes = await postOrdersRoute(
      new Request('http://localhost/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': 'idem-bad-json-1',
        },
        body: '{invalid-json',
      }),
    );
    expect(badJsonRes.status).toBe(400);
  });

  it('rejects guest-to-authenticated Idempotency-Key replay, checks idempotency before Turnstile, and catches rate-limiter errors in route handlers', async () => {
    const paymentAdapter = makeFakePaymentAdapter();

    // Single-use Turnstile token: succeeds once, rejects if invoked a second time.
    let turnstileUses = 0;
    const singleUseTurnstile = async (): Promise<TurnstileVerificationResult> => {
      turnstileUses += 1;
      if (turnstileUses === 1) {
        return { success: true, bypassed: false };
      }
      return {
        success: false,
        bypassed: false,
        errorCodes: ['timeout-or-duplicate'],
      };
    };

    const guestFirst = await placeOrderAtomic(
      makeBaseCheckoutInput({ turnstileToken: 'single-use-tok' }),
      null,
      {
        idempotencyKey: 'idem-guest-turnstile-1',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: singleUseTurnstile,
      },
    );
    expect(guestFirst.replayed).toBe(false);
    expect(turnstileUses).toBe(1);

    // Legitimate retry with same Idempotency-Key must replay without failing single-use Turnstile.
    const guestRetry = await placeOrderAtomic(
      makeBaseCheckoutInput({ turnstileToken: 'single-use-tok' }),
      null,
      {
        idempotencyKey: 'idem-guest-turnstile-1',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: singleUseTurnstile,
      },
    );
    expect(guestRetry.orderId).toBe(guestFirst.orderId);
    expect(guestRetry.replayed).toBe(true);
    expect(turnstileUses).toBe(1);

    // Authenticated actor cannot replay a guest Idempotency-Key (409).
    await expect(
      placeOrderAtomic(
        makeBaseCheckoutInput(),
        { userId: USER_ACTIVE, emailConfirmed: true },
        {
          idempotencyKey: 'idem-guest-turnstile-1',
          sql: sim.sql,
          paymentAdapter,
          rateLimiter: allowAllRateLimiter,
          turnstileVerifier: passTurnstile,
        },
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    // Authenticated order cannot be replayed by guest (409).
    await placeOrderAtomic(
      makeBaseCheckoutInput(),
      { userId: USER_ACTIVE, emailConfirmed: true },
      {
        idempotencyKey: 'idem-auth-owned-1',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      },
    );
    await expect(
      placeOrderAtomic(makeBaseCheckoutInput(), null, {
        idempotencyKey: 'idem-auth-owned-1',
        sql: sim.sql,
        paymentAdapter,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    // Upstash rate limiter network failures inside route handlers return 500 JSON cleanly.
    process.env.RATE_LIMIT_DRIVER = 'upstash';
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'upstash-test-token';
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Upstash unreachable'));
    try {
      const ordersRes = await postOrdersRoute(
        new Request('http://localhost/api/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'idem-upstash-err-1',
          },
          body: JSON.stringify(makeBaseCheckoutInput()),
        }),
      );
      expect(ordersRes.status).toBe(500);
      expect(ordersRes.headers.get('cache-control')).toBe('no-store');

      const quoteRes = await postShippingQuoteRoute(
        new Request('http://localhost/api/shipping/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: [{ variantId: VARIANT_FIJNE_200, qty: 1 }],
            shippingMethod: 'self_pickup',
          }),
        }),
      );
      expect(quoteRes.status).toBe(500);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('isolates failing stock_movements/order_status_logs inserts in savepoints during payment-failure compensation', async () => {
    let savepointCalls = 0;
    let throwCount = 0;

    // Wrap sim.sql so tx exposes postgres.js-style savepoint() and optional log inserts throw.
    const wrappedSql = new Proxy(sim.sql, {
      get(target, prop, receiver) {
        if (prop === 'begin') {
          return async <T>(cb: (tx: unknown) => Promise<T>) =>
            target.begin(async (rawTx) => {
              const txWithSavepoint = new Proxy(rawTx, {
                get(txTarget, txProp, txReceiver) {
                  if (txProp === 'savepoint') {
                    return async <R>(spCb: (sp: unknown) => Promise<R>) => {
                      savepointCalls += 1;
                      const failingSp = new Proxy(txTarget, {
                        apply(fnTarget, thisArg, argArray) {
                          const strings = argArray[0] as TemplateStringsArray | undefined;
                          const q = Array.isArray(strings) ? strings.join(' ') : '';
                          if (
                            q.includes('INSERT INTO public.stock_movements') ||
                            q.includes('INSERT INTO public.order_status_logs')
                          ) {
                            throwCount += 1;
                            throw new Error('simulated optional audit log failure');
                          }
                          return Reflect.apply(fnTarget, thisArg, argArray);
                        },
                      });
                      return spCb(failingSp);
                    };
                  }
                  return Reflect.get(txTarget, txProp, txReceiver);
                },
              });
              return cb(txWithSavepoint);
            });
        }
        return Reflect.get(target, prop, receiver);
      },
    }) as typeof sim.sql;

    const stockBefore = sim.state.variants.find(
      (v) => v.id === VARIANT_FIJNE_200,
    )!.stock;
    const failingPayment = makeFakePaymentAdapter({
      async createPayment() {
        throw new Error('Gateway down');
      },
    });

    await expect(
      placeOrderAtomic(makeBaseCheckoutInput(), null, {
        idempotencyKey: 'idem-savepoint-comp-1',
        sql: wrappedSql,
        paymentAdapter: failingPayment,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      }),
    ).rejects.toMatchObject({ statusCode: 502 });

    expect(savepointCalls).toBeGreaterThanOrEqual(2);
    expect(throwCount).toBeGreaterThanOrEqual(2);
    expect(sim.state.orders[0]?.status).toBe('Dibatalkan');
    expect(
      sim.state.variants.find((v) => v.id === VARIANT_FIJNE_200)!.stock,
    ).toBe(stockBefore);
  });

  it('releases idempotency key after payment init failure so retry creates a new order', async () => {
    const sim = createInMemoryPostgres(createSeededState());
    let shouldFail = true;
    const flakyPayment: PaymentAdapter = {
      driver: 'midtrans_sandbox',
      async createPayment(input) {
        if (shouldFail) throw new Error('Midtrans timeout');
        return {
          provider: 'midtrans_sandbox',
          paymentRef: `PAY-${input.orderId}`,
          paymentUrl: `https://example.com/pay/${input.orderId}`,
        };
      },
      verifyWebhook() {
        throw new Error('unused');
      },
    };

    await expect(
      placeOrderAtomic(makeBaseCheckoutInput(), null, {
        idempotencyKey: 'idem-retry-after-502',
        sql: sim.sql,
        paymentAdapter: flakyPayment,
        rateLimiter: allowAllRateLimiter,
        turnstileVerifier: passTurnstile,
      }),
    ).rejects.toMatchObject({ statusCode: 502 });

    expect(sim.state.orders).toHaveLength(1);
    expect(sim.state.orders[0].status).toBe('Dibatalkan');
    expect(sim.state.orders[0].idempotency_key).toMatch(/^payinit-failed:/);

    shouldFail = false;
    const retried = await placeOrderAtomic(makeBaseCheckoutInput(), null, {
      idempotencyKey: 'idem-retry-after-502',
      sql: sim.sql,
      paymentAdapter: flakyPayment,
      rateLimiter: allowAllRateLimiter,
      turnstileVerifier: passTurnstile,
    });

    expect(retried.replayed).toBe(false);
    expect(retried.order.status).toBe('Menunggu Pembayaran');
    expect(sim.state.orders).toHaveLength(2);
    expect(retried.orderId).not.toBe(sim.state.orders[0].id);
  });

  it('builds non-negative Midtrans item_details whose sum equals gross_amount when voucher applies', () => {
    const items = buildMidtransItems(
      [
        {
          sku: 'PTW-A',
          productNameSnapshot: 'Fijne Dag 46',
          sizeGramsSnapshot: 200,
          grindProfile: 'Biji Utuh',
          qty: 3,
          unitPrice: 33333,
          lineTotal: 99999,
        },
        {
          sku: 'PTW-B',
          productNameSnapshot: 'Mazzel Dragger',
          sizeGramsSnapshot: 250,
          grindProfile: 'Giling Halus',
          qty: 1,
          unitPrice: 40001,
          lineTotal: 40001,
        },
      ],
      15000,
      'Kurir In-House',
      25000,
    );

    expect(items.every((item) => item.price >= 0)).toBe(true);
    const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    expect(total).toBe(99999 + 40001 - 25000 + 15000);
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)(
  'Live PostgreSQL Catalog, Shipping & Checkout Verification',
  () => {
    it('loads seeded catalog and quotes shipping against live DB', async () => {
      const liveSql = postgres(process.env.TEST_DATABASE_URL!, {
        prepare: false,
        max: 2,
        idle_timeout: 10,
        connect_timeout: 10,
      });
      try {
        const catalog = await getPublicCatalog({ sql: liveSql });
        expect(catalog.categories.length).toBeGreaterThanOrEqual(3);
        expect(catalog.products.length).toBeGreaterThanOrEqual(5);
        const firstVariant = catalog.products[0].variants[0];
        const quote = await calculateShippingQuote(
          {
            items: [{ variantId: firstVariant.id, qty: 1 }],
            shippingMethod: 'self_pickup',
          },
          { sql: liveSql },
        );
        expect(quote.shippingCost).toBe(0);
      } finally {
        await liveSql.end();
      }
    });
  },
);
