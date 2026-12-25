import crypto from 'node:crypto';
import postgres from 'postgres';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WhatsappAdapter } from '@/lib/adapters/whatsapp';

const {
  getSqlMock,
  createServerClientMock,
  cookiesMock,
  getUserMock,
} = vi.hoisted(() => ({
  getSqlMock: vi.fn(),
  createServerClientMock: vi.fn(),
  cookiesMock: vi.fn(),
  getUserMock: vi.fn(),
}));

vi.mock('@/lib/db/client', () => ({
  getSql: getSqlMock,
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: createServerClientMock,
}));

vi.mock('next/headers', () => ({
  cookies: cookiesMock,
}));

import { GET as getAdminBetaLogsRoute } from '@/app/api/admin/beta-logs/route';
import { PATCH as patchAdminMemberRoute } from '@/app/api/admin/members/[id]/route';
import { GET as getAdminMembersRoute } from '@/app/api/admin/members/route';
import { PATCH as patchAdminOrderStatusRoute } from '@/app/api/admin/orders/[id]/status/route';
import { GET as getAdminOrdersRoute } from '@/app/api/admin/orders/route';
import { GET as getAdminOverviewRoute } from '@/app/api/admin/overview/route';
import { DELETE as deleteAdminProductRoute } from '@/app/api/admin/products/[id]/route';
import {
  GET as getAdminProductsRoute,
  POST as postAdminProductsRoute,
  PUT as putAdminProductsRoute,
} from '@/app/api/admin/products/route';
import {
  GET as getAdminSettingsRoute,
  PATCH as patchAdminSettingsRoute,
} from '@/app/api/admin/settings/route';
import { GET as getAdminStockMovementsRoute } from '@/app/api/admin/stock-movements/route';
import { PATCH as patchAdminVariantStockRoute } from '@/app/api/admin/variants/[id]/stock/route';
import { resolveAdminActor } from '@/lib/auth/guards';
import { getPublicCatalog } from '@/lib/services/catalog';
import { updateAdminOrderStatus } from '@/lib/services/admin-orders';
import { adjustVariantStock, listAdminProducts } from '@/lib/services/inventory';
import { decodeKeysetCursor } from '@/lib/services/member';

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

const USER_CUSTOMER = '99999999-9999-4999-8999-999999999901';
const USER_PENDING = '99999999-9999-4999-8999-999999999902';
const USER_ACTIVE = '99999999-9999-4999-8999-999999999903';
const USER_ADMIN = '99999999-9999-4999-8999-999999999998';
const USER_OWNER = '99999999-9999-4999-8999-999999999999';

const VARIANT_FIJ_200 = '11111111-1111-4111-8111-000000000001';
const VARIANT_FIJ_500 = '11111111-1111-4111-8111-000000000002';
const VARIANT_MAZ_200 = '11111111-1111-4111-8111-000000000004';
const VARIANT_INACTIVE = '11111111-1111-4111-8111-000000000098';
const VARIANT_DELETED = '11111111-1111-4111-8111-000000000099';
const VARIANT_MISSING = '11111111-1111-4111-8111-000000000404';

const MOV_1 = '22222222-2222-4222-8222-000000000001';
const MOV_2 = '22222222-2222-4222-8222-000000000002';
const MOV_3 = '22222222-2222-4222-8222-000000000003';

interface SimUserProfile {
  id: string;
  email: string;
  full_name: string;
  phone_wa: string | null;
  role: 'customer' | 'admin' | 'owner';
  member_status: 'none' | 'pending' | 'active' | 'suspended';
  member_tier: string;
  business_name: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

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

interface SimOrder {
  id: string;
  user_id: string | null;
  customer_name: string;
  customer_wa: string;
  shipping_method: 'self_pickup' | 'in_house' | 'expedition';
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

interface SimNotificationLog {
  id: string;
  order_id: string | null;
  channel: 'whatsapp' | 'email';
  driver: string;
  recipient: string;
  template_key: string;
  message_body: string;
  status: 'queued' | 'sent' | 'mock_preview' | 'failed';
  metadata: Record<string, unknown>;
  created_at: string;
}

interface SimState {
  userProfiles: SimUserProfile[];
  categories: SimCategory[];
  roastLevels: SimRoastLevel[];
  products: SimProduct[];
  variants: SimVariant[];
  orders: SimOrder[];
  orderItems: SimOrderItem[];
  stockMovements: SimStockMovement[];
  orderStatusLogs: SimOrderStatusLog[];
  notificationLogs: SimNotificationLog[];
  storeSettings: Map<string, unknown>;
  queryLog: string[];
}

function toMicrosecondBigInt(iso: string): bigint {
  const ms = BigInt(Date.parse(iso));
  const fracMatch = /\.(\d{1,6})/.exec(iso);
  const micros = fracMatch
    ? BigInt(fracMatch[1].padEnd(6, '0').slice(3))
    : 0n;
  return ms * 1000n + micros;
}

function likePatternToRegex(pattern: string): RegExp {
  // Matches SQL LIKE ILIKE with ESCAPE '\' semantics for % and _ wildcards.
  let regexStr = '^';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '\\' && i + 1 < pattern.length) {
      const next = pattern[++i];
      regexStr += next.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    } else if (ch === '%') {
      regexStr += '.*';
    } else if (ch === '_') {
      regexStr += '.';
    } else {
      regexStr += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  regexStr += '$';
  return new RegExp(regexStr, 'is');
}

function todayJakartaDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function createSeededState(): SimState {
  const todayStr = todayJakartaDate();
  const todayStart = `${todayStr}T02:00:00.000Z`;
  const todayPaid = `${todayStr}T03:00:00.000Z`;

  return {
    userProfiles: [
      {
        id: USER_CUSTOMER,
        email: 'customer@example.com',
        full_name: 'Pelanggan Biasa',
        phone_wa: '6281200000001',
        role: 'customer',
        member_status: 'none',
        member_tier: 'regular',
        business_name: null,
        approved_by: null,
        approved_at: null,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
      {
        id: USER_PENDING,
        email: 'pending@kedai.id',
        full_name: 'Raka Pending',
        phone_wa: '6281200000002',
        role: 'customer',
        member_status: 'pending',
        member_tier: 'regular',
        business_name: 'Kedai Seduh Raka',
        approved_by: null,
        approved_at: null,
        created_at: '2026-12-02T00:00:00.000Z',
        updated_at: '2026-12-05T00:00:00.000Z',
      },
      {
        id: USER_ACTIVE,
        email: 'member@kedai.id',
        full_name: 'Sinta Aktif',
        phone_wa: '6281200000003',
        role: 'customer',
        member_status: 'active',
        member_tier: 'wholesale',
        business_name: 'Kopi Sinta',
        approved_by: USER_ADMIN,
        approved_at: '2026-12-03T00:00:00.000Z',
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-03T00:00:00.000Z',
      },
      {
        id: USER_ADMIN,
        email: 'admin@patawi.id',
        full_name: 'Admin Patawi',
        phone_wa: '6281111111111',
        role: 'admin',
        member_status: 'none',
        member_tier: 'regular',
        business_name: null,
        approved_by: null,
        approved_at: null,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
      {
        id: USER_OWNER,
        email: 'owner@patawi.id',
        full_name: 'Owner Patawi',
        phone_wa: '6281111111112',
        role: 'owner',
        member_status: 'none',
        member_tier: 'regular',
        business_name: null,
        approved_by: null,
        approved_at: null,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ],
    categories: [
      {
        id: 'arabica',
        name: 'Arabica',
        default_image_url: '/img/fijne.svg',
        sort_order: 1,
        is_active: true,
      },
      {
        id: 'blend',
        name: 'House Blend',
        default_image_url: '/img/mazzel.svg',
        sort_order: 2,
        is_active: true,
      },
    ],
    roastLevels: [
      {
        id: 'medium',
        name: 'Medium',
        default_image_url: '/img/placeholder-bean.svg',
        sort_order: 1,
        is_active: true,
      },
      {
        id: 'dark',
        name: 'Dark',
        default_image_url: '/img/placeholder-bean.svg',
        sort_order: 2,
        is_active: true,
      },
    ],
    products: [
      {
        id: 'fijne-arabica',
        category_id: 'arabica',
        roast_id: 'medium',
        name: 'Fijne Arabica',
        description: 'Single origin Jawa Tengah.',
        tasting_notes: 'Karamel, aprikot',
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
        description: 'House blend andalan.',
        tasting_notes: 'Cokelat hitam',
        image_url: '/img/mazzel.svg',
        is_active: true,
        deleted_at: null,
        version: 1,
      },
      {
        id: 'archived-kopi',
        category_id: 'arabica',
        roast_id: 'medium',
        name: 'Kopi Arsip',
        description: 'Produk lama.',
        tasting_notes: 'Kacang',
        image_url: '/img/placeholder-bean.svg',
        is_active: false,
        deleted_at: '2026-12-01T00:00:00.000Z',
        version: 1,
      },
    ],
    variants: [
      {
        id: VARIANT_FIJ_200,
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
        id: VARIANT_FIJ_500,
        product_id: 'fijne-arabica',
        sku: 'PTW-FIJ-500',
        size_grams: 500,
        weight_grams: 560,
        price_regular: 195000,
        price_member: 165000,
        stock: 4,
        is_active: true,
        version: 1,
      },
      {
        id: VARIANT_MAZ_200,
        product_id: 'mazzel-blend',
        sku: 'PTW-MAZ-200',
        size_grams: 200,
        weight_grams: 240,
        price_regular: 78000,
        price_member: 66000,
        stock: 3,
        is_active: true,
        version: 1,
      },
      {
        id: VARIANT_INACTIVE,
        product_id: 'mazzel-blend',
        sku: 'PTW-MAZ-999',
        size_grams: 999,
        weight_grams: 1050,
        price_regular: 300000,
        price_member: 260000,
        stock: 1,
        is_active: false,
        version: 1,
      },
      {
        id: VARIANT_DELETED,
        product_id: 'archived-kopi',
        sku: 'PTW-ARC-200',
        size_grams: 200,
        weight_grams: 240,
        price_regular: 70000,
        price_member: 60000,
        stock: 2,
        is_active: true,
        version: 1,
      },
    ],
    orders: [
      {
        id: 'PTW-ORD-001',
        user_id: USER_CUSTOMER,
        customer_name: 'Budi Santoso',
        customer_wa: '6281234567890',
        shipping_method: 'expedition',
        shipping_address: 'Jl. Merdeka 100% Purwokerto',
        shipping_area_code: 'jateng',
        courier_name: null,
        tracking_number: null,
        is_member_pricing: false,
        subtotal: 170000,
        shipping_cost: 14000,
        discount_total: 0,
        grand_total: 184000,
        status: 'Diproses',
        payment_status: 'paid',
        payment_provider: 'simulator',
        payment_ref: 'SIM-001',
        payment_url: null,
        expires_at: null,
        paid_at: todayPaid,
        note: '',
        cancel_reason: null,
        created_at: todayStart,
        updated_at: todayPaid,
      },
      {
        id: 'PTW-ORD-002',
        user_id: USER_ACTIVE,
        customer_name: 'Sinta Kopi',
        customer_wa: '6281999998888',
        shipping_method: 'self_pickup',
        shipping_address: '',
        shipping_area_code: null,
        courier_name: null,
        tracking_number: null,
        is_member_pricing: true,
        subtotal: 144000,
        shipping_cost: 0,
        discount_total: 0,
        grand_total: 144000,
        status: 'Baru',
        payment_status: 'paid',
        payment_provider: 'simulator',
        payment_ref: 'SIM-002',
        payment_url: null,
        expires_at: null,
        paid_at: todayPaid,
        note: '',
        cancel_reason: null,
        created_at: todayStart,
        updated_at: todayPaid,
      },
      {
        id: 'PTW-ORD-003',
        user_id: null,
        customer_name: 'Tamu Belum Bayar',
        customer_wa: '6281777776666',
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
        payment_ref: 'SIM-003',
        payment_url: null,
        expires_at: '2026-12-31T23:59:59.000Z',
        paid_at: null,
        note: '',
        cancel_reason: null,
        created_at: '2026-12-08T10:00:00.123100Z',
        updated_at: '2026-12-08T10:00:00.123100Z',
      },
      {
        id: 'PTW-ORD-004',
        user_id: null,
        customer_name: 'Tamu Selesai',
        customer_wa: '6281555554444',
        shipping_method: 'self_pickup',
        shipping_address: '',
        shipping_area_code: null,
        courier_name: null,
        tracking_number: null,
        is_member_pricing: false,
        subtotal: 78000,
        shipping_cost: 0,
        discount_total: 0,
        grand_total: 78000,
        status: 'Selesai',
        payment_status: 'paid',
        payment_provider: 'simulator',
        payment_ref: 'SIM-004',
        payment_url: null,
        expires_at: null,
        paid_at: '2026-12-08T10:00:00.123456Z',
        note: '',
        cancel_reason: null,
        created_at: '2026-12-08T10:00:00.123456Z',
        updated_at: '2026-12-08T10:00:00.123456Z',
      },
    ],
    orderItems: [
      {
        id: 'oi-1',
        order_id: 'PTW-ORD-001',
        product_id: 'fijne-arabica',
        variant_id: VARIANT_FIJ_200,
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 200,
        grind_profile: 'Biji Utuh',
        qty: 2,
        unit_price: 85000,
        line_total: 170000,
      },
      {
        id: 'oi-2a',
        order_id: 'PTW-ORD-002',
        product_id: 'fijne-arabica',
        variant_id: VARIANT_FIJ_200,
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 200,
        grind_profile: 'Biji Utuh',
        qty: 1,
        unit_price: 72000,
        line_total: 72000,
      },
      {
        id: 'oi-2b',
        order_id: 'PTW-ORD-002',
        product_id: 'fijne-arabica',
        variant_id: VARIANT_FIJ_200,
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 200,
        grind_profile: 'Giling Halus',
        qty: 1,
        unit_price: 72000,
        line_total: 72000,
      },
      {
        id: 'oi-3',
        order_id: 'PTW-ORD-003',
        product_id: 'fijne-arabica',
        variant_id: VARIANT_FIJ_200,
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 200,
        grind_profile: 'Biji Utuh',
        qty: 1,
        unit_price: 85000,
        line_total: 85000,
      },
      {
        id: 'oi-4',
        order_id: 'PTW-ORD-004',
        product_id: 'mazzel-blend',
        variant_id: VARIANT_MAZ_200,
        product_name_snapshot: 'Mazzel Blend',
        size_grams_snapshot: 200,
        grind_profile: 'Biji Utuh',
        qty: 1,
        unit_price: 78000,
        line_total: 78000,
      },
    ],
    stockMovements: [
      {
        id: MOV_1,
        variant_id: VARIANT_FIJ_200,
        order_id: null,
        delta: 20,
        balance_after: 20,
        reason: 'initial_stock',
        note: 'Stok awal',
        actor_id: null,
        created_at: '2026-12-08T10:00:00.123100Z',
      },
      {
        id: MOV_2,
        variant_id: VARIANT_MAZ_200,
        order_id: 'PTW-ORD-004',
        delta: -1,
        balance_after: 3,
        reason: 'order_reserve',
        note: 'Reservasi pesanan PTW-ORD-004',
        actor_id: null,
        created_at: '2026-12-08T10:00:00.123456Z',
      },
      {
        id: MOV_3,
        variant_id: VARIANT_FIJ_200,
        order_id: null,
        delta: 5,
        balance_after: 25,
        reason: 'admin_adjust',
        note: 'Batch roast pagi',
        actor_id: USER_ADMIN,
        created_at: '2026-12-09T09:00:00.000000Z',
      },
    ],
    orderStatusLogs: [
      {
        id: 'osl-1',
        order_id: 'PTW-ORD-001',
        from_status: 'Baru',
        to_status: 'Diproses',
        actor_id: USER_ADMIN,
        note: 'Sedang disangrai',
        created_at: todayPaid,
      },
    ],
    notificationLogs: [
      {
        id: '33333333-3333-4333-8333-000000000001',
        order_id: 'PTW-ORD-002',
        channel: 'whatsapp',
        driver: 'mock_preview',
        recipient: '6281999998888',
        template_key: 'order_paid',
        message_body: 'Halo Sinta Kopi, pembayaran pesanan PTW-ORD-002 diterima.',
        status: 'mock_preview',
        metadata: { toStatus: 'Baru' },
        created_at: todayPaid,
      },
    ],
    storeSettings: new Map<string, unknown>([
      [
        'store_status',
        {
          is_open: true,
          closed_message: 'Roastery sedang tutup sementara.',
        },
      ],
      [
        'payment_config',
        {
          allow_cod_pickup: true,
          payment_expiry_minutes: 30,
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
              address: 'Jl. HR Bunyamin, Purwokerto Utara',
            },
            in_house: {
              enabled: true,
              label: 'Kurir In-House Purwokerto',
              flat_fee: 10000,
              areas: ['53111', 'purwokerto'],
            },
            expedition: {
              enabled: true,
              label: 'Ekspedisi',
              base_per_kg: 12000,
              area_rates_per_kg: { jateng: 14000 },
            },
          },
        },
      ],
    ]),
    queryLog: [],
  };
}

function createSimPostgres(state: SimState) {
  function pgError(code: string, message: string) {
    return Object.assign(new Error(message), { code });
  }

  interface TxContext {
    stagedProducts: Map<string, SimProduct>;
    stagedVariants: Map<string, SimVariant>;
    stagedNewVariants: SimVariant[];
    stagedOrders: Map<string, SimOrder>;
    stagedStockMovements: SimStockMovement[];
    stagedStatusLogs: SimOrderStatusLog[];
    stagedUserProfiles: Map<string, SimUserProfile>;
    stagedSettings: Map<string, unknown>;
  }

  function buildRunner(tx: TxContext | null) {
    const getProducts = () => {
      const map = new Map(state.products.map((p) => [p.id, p]));
      if (tx) {
        for (const [id, p] of tx.stagedProducts) map.set(id, p);
      }
      return Array.from(map.values());
    };
    const getVariants = () => {
      const map = new Map(state.variants.map((v) => [v.id, v]));
      if (tx) {
        for (const v of tx.stagedNewVariants) map.set(v.id, v);
        for (const [id, v] of tx.stagedVariants) map.set(id, v);
      }
      return Array.from(map.values());
    };
    const getOrders = () =>
      state.orders.map((o) => tx?.stagedOrders.get(o.id) ?? o);
    const getUserProfiles = () =>
      state.userProfiles.map((u) => tx?.stagedUserProfiles.get(u.id) ?? u);

    return async function runSql<T = Record<string, unknown>[]>(
      strings: TemplateStringsArray,
      ...values: unknown[]
    ): Promise<T> {
      await Promise.resolve();
      const query = strings.join(' ').replace(/\s+/g, ' ').trim();
      const upper = query.toUpperCase();
      state.queryLog.push(query);

      if (upper.includes('FROM PUBLIC.USER_PROFILES') && upper.startsWith('SELECT')) {
        if (upper.includes('COUNT(*)')) {
          const count = getUserProfiles().filter(
            (u) => u.member_status === 'pending',
          ).length;
          return [{ count: String(count) }] as unknown as T;
        }
        if (upper.includes('WHERE ID =')) {
          const userId = String(values[0]);
          const found = getUserProfiles().find((u) => u.id === userId);
          return (found ? [{ ...found }] : []) as unknown as T;
        }
        const memberStatus = values[0] as string | null;
        const searchPattern = values[2] as string | null;
        const regex = searchPattern ? likePatternToRegex(searchPattern) : null;
        const rows = getUserProfiles()
          .filter((u) => (!memberStatus ? true : u.member_status === memberStatus))
          .filter((u) => {
            if (!regex) return true;
            return (
              regex.test(u.email) ||
              regex.test(u.full_name) ||
              regex.test(u.business_name ?? '') ||
              regex.test(u.phone_wa ?? '')
            );
          })
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
          .map((u) => ({ ...u }));
        return rows as unknown as T;
      }

      if (upper.startsWith('UPDATE PUBLIC.USER_PROFILES')) {
        const memberStatus = values[0] as 'active' | 'suspended';
        const memberTier = values[1] as string | null;
        const approvedBy = String(values[3]);
        const userId = String(values[5]);
        const current = getUserProfiles().find((u) => u.id === userId);
        if (!current) return [] as unknown as T;
        const nowIso = new Date().toISOString();
        const updated: SimUserProfile = {
          ...current,
          member_status: memberStatus,
          member_tier: memberTier ?? current.member_tier,
          approved_by: memberStatus === 'active' ? approvedBy : current.approved_by,
          approved_at: memberStatus === 'active' ? nowIso : current.approved_at,
          updated_at: nowIso,
        };
        if (tx) tx.stagedUserProfiles.set(userId, updated);
        else {
          const idx = state.userProfiles.findIndex((u) => u.id === userId);
          state.userProfiles[idx] = updated;
        }
        return [{ ...updated }] as unknown as T;
      }

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.CATEGORIES')) {
        if (upper.includes('WHERE ID =')) {
          const id = String(values[0]);
          const found = state.categories.find((c) => c.id === id);
          return (found ? [{ ...found }] : []) as unknown as T;
        }
        const onlyActive = upper.includes('WHERE IS_ACTIVE = TRUE');
        const rows = state.categories
          .filter((c) => (!onlyActive ? true : c.is_active))
          .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
          .map((c) => ({ ...c }));
        return rows as unknown as T;
      }

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.ROAST_LEVELS')) {
        if (upper.includes('WHERE ID =')) {
          const id = String(values[0]);
          const found = state.roastLevels.find((r) => r.id === id);
          return (found ? [{ ...found }] : []) as unknown as T;
        }
        const onlyActive = upper.includes('WHERE IS_ACTIVE = TRUE');
        const rows = state.roastLevels
          .filter((r) => (!onlyActive ? true : r.is_active))
          .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
          .map((r) => ({ ...r }));
        return rows as unknown as T;
      }

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.STORE_SETTINGS')) {
        if (upper.includes("WHERE KEY = 'SHIPPING_CONFIG'")) {
          const val = state.storeSettings.get('shipping_config');
          return (val ? [{ value: val }] : []) as unknown as T;
        }
        const rows = Array.from(state.storeSettings.entries()).map(([key, value]) => ({
          key,
          value,
        }));
        return rows as unknown as T;
      }

      if (upper.startsWith('INSERT INTO PUBLIC.STORE_SETTINGS')) {
        const [key, valueJson] = values as [string, string];
        const parsed = JSON.parse(valueJson);
        if (tx) tx.stagedSettings.set(key, parsed);
        else state.storeSettings.set(key, parsed);
        return [{ key, value: parsed }] as unknown as T;
      }

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.PRODUCTS')) {
        if (upper.includes('WHERE ID =')) {
          const id = String(values[0]);
          const found = getProducts().find((p) => p.id === id);
          return (found ? [{ ...found }] : []) as unknown as T;
        }
        const onlyActive = upper.includes('IS_ACTIVE = TRUE');
        const excludeDeleted = upper.includes('DELETED_AT IS NULL');
        const rows = getProducts()
          .filter((p) => (!onlyActive ? true : p.is_active))
          .filter((p) => (!excludeDeleted ? true : p.deleted_at === null))
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((p) => ({ ...p }));
        return rows as unknown as T;
      }

      if (upper.startsWith('INSERT INTO PUBLIC.PRODUCTS')) {
        const [id, categoryId, roastId, name, description, tastingNotes, imageUrl, isActive] =
          values as [string, string, string, string, string, string, string, boolean];
        if (getProducts().some((p) => p.id === id)) {
          throw pgError('23505', 'duplicate key value violates unique constraint "products_pkey"');
        }
        const created: SimProduct = {
          id,
          category_id: categoryId,
          roast_id: roastId,
          name,
          description,
          tasting_notes: tastingNotes,
          image_url: imageUrl,
          is_active: isActive,
          deleted_at: null,
          version: 1,
        };
        if (tx) tx.stagedProducts.set(id, created);
        else state.products.push(created);
        return [{ ...created }] as unknown as T;
      }

      if (upper.startsWith('UPDATE PUBLIC.PRODUCTS')) {
        if (upper.includes('SET IS_ACTIVE = FALSE')) {
          const productId = String(values[0]);
          const current = getProducts().find(
            (p) => p.id === productId && p.deleted_at === null,
          );
          if (!current) return [] as unknown as T;
          const nowIso = new Date().toISOString();
          const updated: SimProduct = {
            ...current,
            is_active: false,
            deleted_at: nowIso,
            version: current.version + 1,
          };
          if (tx) tx.stagedProducts.set(productId, updated);
          else {
            const idx = state.products.findIndex((p) => p.id === productId);
            state.products[idx] = updated;
          }
          return [{ ...updated }] as unknown as T;
        }

        const [
          categoryId,
          roastId,
          name,
          description,
          tastingNotes,
          imageUrl,
          isActive,
          productId,
          expectedVersion,
        ] = values as [string, string, string, string, string, string, boolean, string, number];
        const current = getProducts().find(
          (p) =>
            p.id === productId &&
            p.version === Number(expectedVersion) &&
            p.deleted_at === null,
        );
        if (!current) return [] as unknown as T;
        const updated: SimProduct = {
          ...current,
          category_id: categoryId,
          roast_id: roastId,
          name,
          description,
          tasting_notes: tastingNotes,
          image_url: imageUrl,
          is_active: isActive,
          version: current.version + 1,
        };
        if (tx) tx.stagedProducts.set(productId, updated);
        else {
          const idx = state.products.findIndex((p) => p.id === productId);
          state.products[idx] = updated;
        }
        return [{ ...updated }] as unknown as T;
      }

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.PRODUCT_VARIANTS')) {
        if (upper.includes('PV.STOCK <= 5')) {
          const productMap = new Map(getProducts().map((p) => [p.id, p]));
          const rows = getVariants()
            .filter((v) => {
              const p = productMap.get(v.product_id);
              return (
                v.stock <= 5 &&
                v.is_active &&
                p &&
                p.is_active &&
                p.deleted_at === null
              );
            })
            .sort((a, b) => a.stock - b.stock || a.size_grams - b.size_grams)
            .map((v) => ({
              id: v.id,
              product_id: v.product_id,
              product_name: productMap.get(v.product_id)!.name,
              sku: v.sku,
              size_grams: v.size_grams,
              stock: v.stock,
            }));
          return rows as unknown as T;
        }
        if (upper.includes('INNER JOIN PUBLIC.PRODUCTS')) {
          const productMap = new Map(getProducts().map((p) => [p.id, p]));
          const rows = getVariants()
            .filter((v) => {
              const p = productMap.get(v.product_id);
              return v.is_active && p && p.is_active && p.deleted_at === null;
            })
            .sort((a, b) => a.size_grams - b.size_grams || a.sku.localeCompare(b.sku))
            .map((v) => ({ ...v }));
          return rows as unknown as T;
        }
        if (upper.includes('WHERE PRODUCT_ID = ANY')) {
          const rawParam = values[0] as { value?: string[] } | string[];
          const productIds = Array.isArray(rawParam)
            ? rawParam
            : Array.isArray(rawParam?.value)
              ? rawParam.value
              : [];
          const rows = getVariants()
            .filter((v) => productIds.includes(v.product_id))
            .sort((a, b) => a.size_grams - b.size_grams || a.sku.localeCompare(b.sku))
            .map((v) => ({ ...v }));
          return rows as unknown as T;
        }
        if (upper.includes('WHERE PRODUCT_ID =')) {
          const productId = String(values[0]);
          return getVariants()
            .filter((v) => v.product_id === productId)
            .sort((a, b) => a.size_grams - b.size_grams || a.sku.localeCompare(b.sku))
            .map((v) => ({ ...v })) as unknown as T;
        }
        if (upper.includes('WHERE ID = ANY')) {
          const rawParam = values[0] as { value?: string[] } | string[];
          const ids = Array.isArray(rawParam)
            ? rawParam
            : Array.isArray(rawParam?.value)
              ? rawParam.value
              : [];
          return getVariants()
            .filter((v) => ids.includes(v.id))
            .sort((a, b) => a.id.localeCompare(b.id))
            .map((v) => ({ ...v })) as unknown as T;
        }
        if (upper.includes('WHERE ID =')) {
          const id = String(values[0]);
          const found = getVariants().find((v) => v.id === id);
          return (found ? [{ ...found }] : []) as unknown as T;
        }
      }

      if (upper.startsWith('INSERT INTO PUBLIC.PRODUCT_VARIANTS')) {
        const [productId, sku, sizeGrams, weightGrams, priceRegular, priceMember, isActive] =
          values as [string, string, number, number, number, number, boolean];
        const existing = getVariants();
        if (existing.some((v) => v.sku.toLowerCase() === sku.toLowerCase())) {
          throw pgError('23505', 'duplicate key value violates unique constraint "product_variants_sku_key"');
        }
        if (
          existing.some(
            (v) => v.product_id === productId && v.size_grams === Number(sizeGrams),
          )
        ) {
          throw pgError('23505', 'duplicate key value violates unique constraint "product_variants_product_id_size_grams_key"');
        }
        const created: SimVariant = {
          id: crypto.randomUUID(),
          product_id: productId,
          sku,
          size_grams: Number(sizeGrams),
          weight_grams: Number(weightGrams),
          price_regular: Number(priceRegular),
          price_member: Number(priceMember),
          stock: 0,
          is_active: isActive,
          version: 1,
        };
        if (tx) tx.stagedNewVariants.push(created);
        else state.variants.push(created);
        return [{ ...created }] as unknown as T;
      }

      if (upper.startsWith('UPDATE PUBLIC.PRODUCT_VARIANTS')) {
        if (upper.includes('SET STOCK = STOCK +')) {
          const delta = Number(values[0]);
          const variantId = String(values[1]);
          const requireNonNegative = upper.includes('STOCK +') && upper.includes('>= 0');
          const current = getVariants().find((v) => v.id === variantId);
          if (!current) return [] as unknown as T;
          if (requireNonNegative && current.stock + delta < 0) {
            return [] as unknown as T;
          }
          const updated: SimVariant = { ...current, stock: current.stock + delta };
          if (tx) tx.stagedVariants.set(variantId, updated);
          else {
            const idx = state.variants.findIndex((v) => v.id === variantId);
            state.variants[idx] = updated;
          }
          return [{ ...updated }] as unknown as T;
        }

        if (upper.includes('SET IS_ACTIVE = FALSE')) {
          const productId = String(values[0]);
          const rawKept = values[1] as { value?: string[] } | string[];
          const keptIds = Array.isArray(rawKept)
            ? rawKept
            : Array.isArray(rawKept?.value)
              ? rawKept.value
              : [];
          for (const v of getVariants()) {
            if (v.product_id === productId && !keptIds.includes(v.id) && v.is_active) {
              const updated: SimVariant = { ...v, is_active: false, version: v.version + 1 };
              if (tx) tx.stagedVariants.set(v.id, updated);
              else {
                const idx = state.variants.findIndex((item) => item.id === v.id);
                state.variants[idx] = updated;
              }
            }
          }
          return [] as unknown as T;
        }

        const hasVersionCheck = upper.includes('AND VERSION =');
        const [
          sku,
          sizeGrams,
          weightGrams,
          priceRegular,
          priceMember,
          isActive,
          variantId,
          productId,
          expectedVersion,
        ] = values as [string, number, number, number, number, boolean, string, string, number?];

        const current = getVariants().find(
          (v) =>
            v.id === variantId &&
            v.product_id === productId &&
            (!hasVersionCheck || v.version === Number(expectedVersion)),
        );
        if (!current) return [] as unknown as T;

        const others = getVariants().filter((v) => v.id !== variantId);
        if (others.some((v) => v.sku.toLowerCase() === sku.toLowerCase())) {
          throw pgError('23505', 'duplicate sku');
        }
        if (
          others.some(
            (v) => v.product_id === productId && v.size_grams === Number(sizeGrams),
          )
        ) {
          throw pgError('23505', 'duplicate size_grams');
        }

        const updated: SimVariant = {
          ...current,
          sku,
          size_grams: Number(sizeGrams),
          weight_grams: Number(weightGrams),
          price_regular: Number(priceRegular),
          price_member: Number(priceMember),
          is_active: isActive,
          version: current.version + 1,
        };
        if (tx) tx.stagedVariants.set(variantId, updated);
        else {
          const idx = state.variants.findIndex((v) => v.id === variantId);
          state.variants[idx] = updated;
        }
        return [{ ...updated }] as unknown as T;
      }

      if (upper.startsWith('INSERT INTO PUBLIC.STOCK_MOVEMENTS')) {
        if (upper.includes('FROM UNNEST')) {
          const [orderId, reason, note, actorId, variantIds, deltas, balancesAfter] =
            values as [string, string, string, string | null, string[], number[], number[]];
          const inserted: SimStockMovement[] = [];
          for (let i = 0; i < variantIds.length; i++) {
            const row: SimStockMovement = {
              id: crypto.randomUUID(),
              variant_id: variantIds[i],
              order_id: orderId,
              delta: Number(deltas[i]),
              balance_after: Number(balancesAfter[i]),
              reason,
              note,
              actor_id: actorId,
              created_at: new Date().toISOString(),
            };
            inserted.push(row);
            if (tx) tx.stagedStockMovements.push(row);
            else state.stockMovements.push(row);
          }
          return inserted as unknown as T;
        }

        const [variantId, orderId, delta, balanceAfter, reason, note, actorId] =
          values as [string, string | null, number, number, string, string, string | null];
        const row: SimStockMovement = {
          id: crypto.randomUUID(),
          variant_id: variantId,
          order_id: orderId,
          delta: Number(delta),
          balance_after: Number(balanceAfter),
          reason,
          note,
          actor_id: actorId,
          created_at: new Date().toISOString(),
        };
        if (tx) tx.stagedStockMovements.push(row);
        else state.stockMovements.push(row);
        return [{ ...row }] as unknown as T;
      }

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.STOCK_MOVEMENTS')) {
        const variantFilter = values[0] as string | null;
        const reasonFilter = values[2] as string | null;
        const cursorCreatedAt = values[4] as string | null;
        const cursorId = values[6] as string | null;
        const limit = Number(values[7]);
        const variantMap = new Map(getVariants().map((v) => [v.id, v]));
        const productMap = new Map(getProducts().map((p) => [p.id, p]));
        const userMap = new Map(getUserProfiles().map((u) => [u.id, u]));

        const rows = state.stockMovements
          .filter((m) => (!variantFilter ? true : m.variant_id === variantFilter))
          .filter((m) => (!reasonFilter ? true : m.reason === reasonFilter))
          .filter((m) => {
            if (!cursorCreatedAt || !cursorId) return true;
            const mTime = toMicrosecondBigInt(m.created_at);
            const cTime = toMicrosecondBigInt(cursorCreatedAt);
            if (mTime !== cTime) return mTime < cTime;
            return m.id < cursorId;
          })
          .sort((a, b) => {
            const bTime = toMicrosecondBigInt(b.created_at);
            const aTime = toMicrosecondBigInt(a.created_at);
            if (bTime !== aTime) return bTime > aTime ? 1 : -1;
            return b.id.localeCompare(a.id);
          })
          .slice(0, Number(limit))
          .map((m) => {
            const variant = variantMap.get(m.variant_id);
            const product = variant ? productMap.get(variant.product_id) : undefined;
            const actor = m.actor_id ? userMap.get(m.actor_id) : undefined;
            return {
              ...m,
              sku: variant?.sku,
              product_name: product?.name,
              size_grams: variant?.size_grams,
              actor_email: actor?.email ?? null,
              created_at: new Date(m.created_at),
              cursor_created_at: m.created_at,
            };
          });
        return rows as unknown as T;
      }

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.ORDERS')) {
        if (upper.includes('PENDING_ORDERS_COUNT')) {
          const [todayStartIso, todayEndIso] = values as [string, string];
          const startMs = Date.parse(todayStartIso);
          const endMs = Date.parse(todayEndIso);
          const allOrders = getOrders();
          const pendingOrdersCount = allOrders.filter(
            (o) => o.status === 'Menunggu Pembayaran' || o.status === 'Baru',
          ).length;
          const processingOrdersCount = allOrders.filter(
            (o) =>
              o.status === 'Diproses' ||
              o.status === 'Siap Diambil' ||
              o.status === 'Dikirim',
          ).length;
          const todayOrderCount = allOrders.filter((o) => {
            const ms = Date.parse(o.created_at);
            return ms >= startMs && ms <= endMs;
          }).length;
          const todayPaidRevenue = allOrders
            .filter((o) => {
              if (o.payment_status !== 'paid' || o.status === 'Dibatalkan') return false;
              const ms = Date.parse(o.paid_at ?? o.created_at);
              return ms >= startMs && ms <= endMs;
            })
            .reduce((sum, o) => sum + Number(o.grand_total), 0);
          return [
            {
              pending_orders_count: String(pendingOrdersCount),
              processing_orders_count: String(processingOrdersCount),
              today_order_count: String(todayOrderCount),
              today_paid_revenue: String(todayPaidRevenue),
            },
          ] as unknown as T;
        }

        if (upper.includes('WHERE ID =')) {
          const orderId = String(values[0]);
          const found = getOrders().find((o) => o.id === orderId);
          return (found ? [{ ...found }] : []) as unknown as T;
        }

        const statusFilter = values[0] as string | null;
        const searchPattern = values[2] as string | null;
        const fromIso = values[6] as string | null;
        const toIso = values[8] as string | null;
        const cursorCreatedAt = values[10] as string | null;
        const cursorId = values[12] as string | null;
        const limit = Number(values[13]);
        const regex = searchPattern ? likePatternToRegex(searchPattern) : null;
        const rows = getOrders()
          .filter((o) => (!statusFilter ? true : o.status === statusFilter))
          .filter((o) => {
            if (!regex) return true;
            return (
              regex.test(o.id) ||
              regex.test(o.customer_name) ||
              regex.test(o.customer_wa)
            );
          })
          .filter((o) =>
            !fromIso ? true : toMicrosecondBigInt(o.created_at) >= toMicrosecondBigInt(fromIso),
          )
          .filter((o) =>
            !toIso ? true : toMicrosecondBigInt(o.created_at) <= toMicrosecondBigInt(toIso),
          )
          .filter((o) => {
            if (!cursorCreatedAt || !cursorId) return true;
            const oTime = toMicrosecondBigInt(o.created_at);
            const cTime = toMicrosecondBigInt(cursorCreatedAt);
            if (oTime !== cTime) return oTime < cTime;
            return o.id < cursorId;
          })
          .sort((a, b) => {
            const bTime = toMicrosecondBigInt(b.created_at);
            const aTime = toMicrosecondBigInt(a.created_at);
            if (bTime !== aTime) return bTime > aTime ? 1 : -1;
            return b.id.localeCompare(a.id);
          })
          .slice(0, Number(limit))
          .map((o) => ({
            ...o,
            created_at: new Date(o.created_at),
            cursor_created_at: o.created_at,
          }));
        return rows as unknown as T;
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
        ] = values as [string, string, boolean, string | null, string | null, string | null, string];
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
        if (tx) tx.stagedOrders.set(orderId, updated);
        else {
          const idx = state.orders.findIndex((o) => o.id === orderId);
          state.orders[idx] = updated;
        }
        return [{ ...updated }] as unknown as T;
      }

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.ORDER_ITEMS')) {
        if (upper.includes('WHERE ORDER_ID = ANY')) {
          const rawParam = values[0] as { value?: string[] } | string[];
          const orderIds = Array.isArray(rawParam)
            ? rawParam
            : Array.isArray(rawParam?.value)
              ? rawParam.value
              : [];
          return state.orderItems
            .filter((i) => orderIds.includes(i.order_id))
            .map((i) => ({ ...i })) as unknown as T;
        }
        const orderId = String(values[0]);
        return state.orderItems
          .filter((i) => i.order_id === orderId)
          .map((i) => ({ ...i })) as unknown as T;
      }

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.ORDER_STATUS_LOGS')) {
        if (upper.includes('WHERE ORDER_ID = ANY')) {
          const rawParam = values[0] as { value?: string[] } | string[];
          const orderIds = Array.isArray(rawParam)
            ? rawParam
            : Array.isArray(rawParam?.value)
              ? rawParam.value
              : [];
          return [...state.orderStatusLogs, ...(tx?.stagedStatusLogs ?? [])]
            .filter((l) => orderIds.includes(l.order_id))
            .sort((a, b) => a.created_at.localeCompare(b.created_at))
            .map((l) => ({ ...l })) as unknown as T;
        }
        const orderId = String(values[0]);
        return [...state.orderStatusLogs, ...(tx?.stagedStatusLogs ?? [])]
          .filter((l) => l.order_id === orderId)
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((l) => ({ ...l })) as unknown as T;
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
        else state.orderStatusLogs.push(row);
        return [{ ...row }] as unknown as T;
      }

      if (upper.startsWith('INSERT INTO PUBLIC.NOTIFICATION_LOGS')) {
        const [orderId, channel, driver, recipient, templateKey, messageBody, status, metadataJson] =
          values as [
            string | null,
            'whatsapp' | 'email',
            string,
            string,
            string,
            string,
            'queued' | 'sent' | 'mock_preview' | 'failed',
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
        state.notificationLogs.push(row);
        return [{ id: row.id }] as unknown as T;
      }

      if (upper.startsWith('SELECT') && upper.includes('FROM PUBLIC.NOTIFICATION_LOGS')) {
        const cursorCreatedAt = values[0] as string | null;
        const cursorId = values[2] as string | null;
        const limit = Number(values[3]);
        const rows = state.notificationLogs
          .filter((n) => {
            if (!cursorCreatedAt || !cursorId) return true;
            const nTime = toMicrosecondBigInt(n.created_at);
            const cTime = toMicrosecondBigInt(cursorCreatedAt);
            if (nTime !== cTime) return nTime < cTime;
            return n.id < cursorId;
          })
          .sort((a, b) => {
            const bTime = toMicrosecondBigInt(b.created_at);
            const aTime = toMicrosecondBigInt(a.created_at);
            if (bTime !== aTime) return bTime > aTime ? 1 : -1;
            return b.id.localeCompare(a.id);
          })
          .slice(0, Number(limit))
          .map((n) => ({
            ...n,
            created_at: new Date(n.created_at),
            cursor_created_at: n.created_at,
          }));
        return rows as unknown as T;
      }

      throw new Error(`Unsupported query in admin simulator: ${query}`);
    };
  }

  function attachHelpers<T extends object>(runner: T): T & { array: <V>(xs: V[]) => V[] } {
    return Object.assign(runner, {
      array: <V,>(xs: V[]) => xs,
    });
  }

  const rootSql = Object.assign(attachHelpers(buildRunner(null)), {
    async begin<T>(cb: (txSql: postgres.TransactionSql) => Promise<T>): Promise<T> {
      const txCtx: TxContext = {
        stagedProducts: new Map(),
        stagedVariants: new Map(),
        stagedNewVariants: [],
        stagedOrders: new Map(),
        stagedStockMovements: [],
        stagedStatusLogs: [],
        stagedUserProfiles: new Map(),
        stagedSettings: new Map(),
      };
      const txRunner = attachHelpers(buildRunner(txCtx)) as unknown as postgres.TransactionSql;
      const result = await cb(txRunner);
      for (const [id, prod] of txCtx.stagedProducts) {
        const idx = state.products.findIndex((p) => p.id === id);
        if (idx === -1) state.products.push(prod);
        else state.products[idx] = prod;
      }
      for (const v of txCtx.stagedNewVariants) {
        state.variants.push(v);
      }
      for (const [id, variant] of txCtx.stagedVariants) {
        const idx = state.variants.findIndex((v) => v.id === id);
        if (idx !== -1) state.variants[idx] = variant;
      }
      for (const [id, order] of txCtx.stagedOrders) {
        const idx = state.orders.findIndex((o) => o.id === id);
        if (idx !== -1) state.orders[idx] = order;
      }
      for (const [id, user] of txCtx.stagedUserProfiles) {
        const idx = state.userProfiles.findIndex((u) => u.id === id);
        if (idx !== -1) state.userProfiles[idx] = user;
      }
      for (const [key, val] of txCtx.stagedSettings) {
        state.storeSettings.set(key, val);
      }
      state.stockMovements.push(...txCtx.stagedStockMovements);
      state.orderStatusLogs.push(...txCtx.stagedStatusLogs);
      return result;
    },
  });

  return rootSql as unknown as postgres.Sql;
}

describe('Task 8: Admin Operations API', () => {
  let state: SimState;
  let simSql: postgres.Sql;
  const originalEnv = { ...process.env };

  function authAs(userId: string, metadata?: Record<string, unknown>) {
    getUserMock.mockResolvedValue({
      data: {
        user: {
          id: userId,
          email_confirmed_at: '2026-12-01T00:00:00.000Z',
          user_metadata: metadata ?? {},
        },
      },
      error: null,
    });
  }

  beforeEach(() => {
    process.env = { ...originalEnv, ...VALID_STAGING_ENV };
    state = createSeededState();
    simSql = createSimPostgres(state);
    getSqlMock.mockReturnValue(simSql);

    getUserMock.mockReset();
    cookiesMock.mockReset();
    createServerClientMock.mockReset();

    cookiesMock.mockResolvedValue({
      getAll: () => [],
      set: vi.fn(),
    });
    createServerClientMock.mockImplementation(() => ({
      auth: {
        getUser: getUserMock,
      },
    }));
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.clearAllMocks();
  });

  describe('RBAC guards on all /api/admin/* endpoints', () => {
    it('returns 401 when unauthenticated and 403 for customers (even with admin metadata)', async () => {
      const checks: Array<() => Promise<Response>> = [
        () => getAdminOverviewRoute(new Request('https://patawi.test/api/admin/overview')),
        () => getAdminOrdersRoute(new Request('https://patawi.test/api/admin/orders')),
        () =>
          patchAdminOrderStatusRoute(
            new Request('https://patawi.test/api/admin/orders/PTW-ORD-001/status', {
              method: 'PATCH',
              body: JSON.stringify({ status: 'Selesai' }),
            }),
            { params: Promise.resolve({ id: 'PTW-ORD-001' }) },
          ),
        () => getAdminProductsRoute(new Request('https://patawi.test/api/admin/products')),
        () =>
          postAdminProductsRoute(
            new Request('https://patawi.test/api/admin/products', {
              method: 'POST',
              body: '{}',
            }),
          ),
        () =>
          putAdminProductsRoute(
            new Request('https://patawi.test/api/admin/products', {
              method: 'PUT',
              body: '{}',
            }),
          ),
        () =>
          deleteAdminProductRoute(
            new Request('https://patawi.test/api/admin/products/fijne-arabica', {
              method: 'DELETE',
            }),
            { params: Promise.resolve({ id: 'fijne-arabica' }) },
          ),
        () =>
          patchAdminVariantStockRoute(
            new Request(`https://patawi.test/api/admin/variants/${VARIANT_FIJ_200}/stock`, {
              method: 'PATCH',
              body: '{}',
            }),
            { params: Promise.resolve({ id: VARIANT_FIJ_200 }) },
          ),
        () =>
          getAdminStockMovementsRoute(
            new Request('https://patawi.test/api/admin/stock-movements'),
          ),
        () => getAdminMembersRoute(new Request('https://patawi.test/api/admin/members')),
        () =>
          patchAdminMemberRoute(
            new Request(`https://patawi.test/api/admin/members/${USER_PENDING}`, {
              method: 'PATCH',
              body: '{}',
            }),
            { params: Promise.resolve({ id: USER_PENDING }) },
          ),
        () => getAdminSettingsRoute(new Request('https://patawi.test/api/admin/settings')),
        () =>
          patchAdminSettingsRoute(
            new Request('https://patawi.test/api/admin/settings', {
              method: 'PATCH',
              body: '{}',
            }),
          ),
        () => getAdminBetaLogsRoute(new Request('https://patawi.test/api/admin/beta-logs')),
      ];

      for (const invoke of checks) {
        const res = await invoke();
        expect(res.status).toBe(401);
        expect(res.headers.get('cache-control')).toBe('no-store');
      }

      authAs(USER_CUSTOMER, { role: 'owner' });
      const custRes = await getAdminOverviewRoute(
        new Request('https://patawi.test/api/admin/overview', {
          headers: { authorization: 'Bearer customer-jwt' },
        }),
      );
      expect(custRes.status).toBe(403);

      // Direct resolveAdminActor rejects non-admin roles even when actor or requireAdminFn is injected.
      await expect(
        resolveAdminActor({
          actor: {
            id: USER_CUSTOMER,
            email: 'customer@example.com',
            fullName: 'Pelanggan Biasa',
            phoneWa: '6281200000001',
            role: 'customer',
            memberStatus: 'none',
            memberTier: 'regular',
            businessName: null,
          },
        }),
      ).rejects.toMatchObject({ statusCode: 403 });

      await expect(
        resolveAdminActor({
          requireAdminFn: async () => ({
            id: USER_CUSTOMER,
            email: 'customer@example.com',
            fullName: 'Pelanggan Biasa',
            phoneWa: '6281200000001',
            role: 'customer',
            memberStatus: 'none',
            memberTier: 'regular',
            businessName: null,
          }),
        }),
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    it('allows owner role in addition to admin role', async () => {
      authAs(USER_OWNER);
      const res = await getAdminOverviewRoute(
        new Request('https://patawi.test/api/admin/overview', {
          headers: { authorization: 'Bearer owner-jwt' },
        }),
      );
      expect(res.status).toBe(200);
    });
  });

  describe('GET /api/admin/overview', () => {
    it('returns real queue counts, lowStockVariants <= 5, today totals, and storeStatus', async () => {
      authAs(USER_ADMIN);
      const res = await getAdminOverviewRoute(
        new Request('https://patawi.test/api/admin/overview', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({
        pendingOrdersCount: 2,
        processingOrdersCount: 1,
        pendingMembersCount: 1,
        lowStockVariants: [
          {
            id: VARIANT_MAZ_200,
            productId: 'mazzel-blend',
            productName: 'Mazzel Blend',
            sku: 'PTW-MAZ-200',
            sizeGrams: 200,
            stock: 3,
          },
          {
            id: VARIANT_FIJ_500,
            productId: 'fijne-arabica',
            productName: 'Fijne Arabica',
            sku: 'PTW-FIJ-500',
            sizeGrams: 500,
            stock: 4,
          },
        ],
        todayOrderCount: 2,
        todayPaidRevenue: 328000,
        storeStatus: {
          is_open: true,
          closed_message: 'Roastery sedang tutup sementara.',
        },
      });
    });
  });

  describe('GET /api/admin/orders & PATCH /api/admin/orders/[id]/status', () => {
    it('filters orders by status, q (escaping LIKE wildcards), date range, and paginates with microsecond keyset cursor', async () => {
      authAs(USER_ADMIN);
      state.queryLog = [];

      const page1Res = await getAdminOrdersRoute(
        new Request('https://patawi.test/api/admin/orders?limit=2', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(page1Res.status).toBe(200);
      const page1 = await page1Res.json();
      expect(page1.items.map((o: { id: string }) => o.id)).toEqual([
        'PTW-ORD-002',
        'PTW-ORD-001',
      ]);
      expect(typeof page1.nextCursor).toBe('string');

      // Ensure batch queries only (no N+1 on order_items or order_status_logs).
      expect(
        state.queryLog.filter((q) => q.toUpperCase().includes('FROM PUBLIC.ORDER_ITEMS')),
      ).toHaveLength(1);
      expect(
        state.queryLog.filter((q) =>
          q.toUpperCase().includes('FROM PUBLIC.ORDER_STATUS_LOGS'),
        ),
      ).toHaveLength(1);

      const page2Res = await getAdminOrdersRoute(
        new Request(
          `https://patawi.test/api/admin/orders?limit=2&cursor=${encodeURIComponent(page1.nextCursor)}`,
          { headers: { authorization: 'Bearer admin-jwt' } },
        ),
      );
      expect(page2Res.status).toBe(200);
      const page2 = await page2Res.json();
      expect(page2.items.map((o: { id: string }) => o.id)).toEqual([
        'PTW-ORD-004',
        'PTW-ORD-003',
      ]);
      expect(page2.nextCursor).toBeNull();

      // Sub-millisecond cursor preservation check between PTW-ORD-004 (.123456Z) and PTW-ORD-003 (.123100Z).
      const microPage1Res = await getAdminOrdersRoute(
        new Request('https://patawi.test/api/admin/orders?limit=1&from=2026-12-08&to=2026-12-08', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(microPage1Res.status).toBe(200);
      const microPage1 = await microPage1Res.json();
      expect(microPage1.items.map((o: { id: string }) => o.id)).toEqual(['PTW-ORD-004']);
      expect(decodeKeysetCursor(microPage1.nextCursor)).toEqual({
        createdAt: '2026-12-08T10:00:00.123456Z',
        id: 'PTW-ORD-004',
      });

      const microPage2Res = await getAdminOrdersRoute(
        new Request(
          `https://patawi.test/api/admin/orders?limit=1&from=2026-12-08&to=2026-12-08&cursor=${encodeURIComponent(microPage1.nextCursor)}`,
          { headers: { authorization: 'Bearer admin-jwt' } },
        ),
      );
      expect(microPage2Res.status).toBe(200);
      const microPage2 = await microPage2Res.json();
      expect(microPage2.items.map((o: { id: string }) => o.id)).toEqual(['PTW-ORD-003']);
      expect(microPage2.nextCursor).toBeNull();

      const statusRes = await getAdminOrdersRoute(
        new Request('https://patawi.test/api/admin/orders?status=Baru&q=Sinta', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(statusRes.status).toBe(200);
      const statusBody = await statusRes.json();
      expect(statusBody.items.map((o: { id: string }) => o.id)).toEqual(['PTW-ORD-002']);

      const badCursorRes = await getAdminOrdersRoute(
        new Request('https://patawi.test/api/admin/orders?cursor=2026-12-08', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(badCursorRes.status).toBe(400);

      const badDateRes = await getAdminOrdersRoute(
        new Request('https://patawi.test/api/admin/orders?from=2026-02-30', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(badDateRes.status).toBe(400);

      // Escaped LIKE wildcard '%' must not match all orders.
      const wildcardRes = await getAdminOrdersRoute(
        new Request('https://patawi.test/api/admin/orders?q=%25', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(wildcardRes.status).toBe(200);
      expect((await wildcardRes.json()).items).toHaveLength(0);

      const badStatusRes = await getAdminOrdersRoute(
        new Request('https://patawi.test/api/admin/orders?status=Bogus', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(badStatusRes.status).toBe(400);

      const badRangeRes = await getAdminOrdersRoute(
        new Request('https://patawi.test/api/admin/orders?from=2026-12-10&to=2026-12-01', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(badRangeRes.status).toBe(400);
    });

    it('enforces tracking_number for Dikirim, cancel_reason + restock for Dibatalkan, and logs WhatsApp notifications', async () => {
      authAs(USER_ADMIN);

      const missingTrackingRes = await patchAdminOrderStatusRoute(
        new Request('https://patawi.test/api/admin/orders/PTW-ORD-001/status', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({ status: 'Dikirim', courierName: 'JNE' }),
        }),
        { params: Promise.resolve({ id: 'PTW-ORD-001' }) },
      );
      expect(missingTrackingRes.status).toBe(400);

      const shippedRes = await patchAdminOrderStatusRoute(
        new Request('https://patawi.test/api/admin/orders/PTW-ORD-001/status', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            status: 'Dikirim',
            courierName: 'JNE Express',
            trackingNumber: 'JNE-998877',
          }),
        }),
        { params: Promise.resolve({ id: 'PTW-ORD-001' }) },
      );
      expect(shippedRes.status).toBe(200);
      const shippedBody = await shippedRes.json();
      expect(shippedBody.order.status).toBe('Dikirim');
      expect(shippedBody.order.trackingNumber).toBe('JNE-998877');
      expect(
        state.notificationLogs.some(
          (n) => n.order_id === 'PTW-ORD-001' && n.template_key === 'order_shipped',
        ),
      ).toBe(true);

      const missingReasonRes = await patchAdminOrderStatusRoute(
        new Request('https://patawi.test/api/admin/orders/PTW-ORD-002/status', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({ status: 'Dibatalkan' }),
        }),
        { params: Promise.resolve({ id: 'PTW-ORD-002' }) },
      );
      expect(missingReasonRes.status).toBe(400);

      // PTW-ORD-002 has 2 multi-grind lines of VARIANT_FIJ_200 (1 + 1 = 2); cancelling restocks 20 -> 22.
      const cancelRes = await patchAdminOrderStatusRoute(
        new Request('https://patawi.test/api/admin/orders/PTW-ORD-002/status', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            status: 'Dibatalkan',
            cancelReason: 'Stok kemasan habis',
          }),
        }),
        { params: Promise.resolve({ id: 'PTW-ORD-002' }) },
      );
      expect(cancelRes.status).toBe(200);
      const cancelBody = await cancelRes.json();
      expect(cancelBody.order.status).toBe('Dibatalkan');
      expect(cancelBody.order.cancelReason).toBe('Stok kemasan habis');
      expect(
        state.variants.find((v) => v.id === VARIANT_FIJ_200)?.stock,
      ).toBe(22);
      expect(
        state.stockMovements.some(
          (m) =>
            m.order_id === 'PTW-ORD-002' &&
            m.delta === 2 &&
            m.reason === 'order_cancel_restock' &&
            m.actor_id === USER_ADMIN,
        ),
      ).toBe(true);
      expect(
        state.notificationLogs.some(
          (n) => n.order_id === 'PTW-ORD-002' && n.template_key === 'order_cancelled',
        ),
      ).toBe(true);

      const invalidJumpRes = await patchAdminOrderStatusRoute(
        new Request('https://patawi.test/api/admin/orders/PTW-ORD-004/status', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            status: 'Baru',
            confirmManualPayment: true,
            note: 'Bukti transfer diverifikasi manual oleh admin',
          }),
        }),
        { params: Promise.resolve({ id: 'PTW-ORD-004' }) },
      );
      expect(invalidJumpRes.status).toBe(409);

      const notFoundOrderRes = await patchAdminOrderStatusRoute(
        new Request('https://patawi.test/api/admin/orders/PTW-MISSING/status', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            status: 'Baru',
            confirmManualPayment: true,
            note: 'Bukti transfer diverifikasi manual oleh admin',
          }),
        }),
        { params: Promise.resolve({ id: 'PTW-MISSING' }) },
      );
      expect(notFoundOrderRes.status).toBe(404);

      // Paid -> Baru -> Diproses -> Siap Diambil triggers order_ready_pickup WhatsApp log.
      await patchAdminOrderStatusRoute(
        new Request('https://patawi.test/api/admin/orders/PTW-ORD-003/status', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            status: 'Baru',
            confirmManualPayment: true,
            note: 'Bukti transfer diverifikasi manual oleh admin',
          }),
        }),
        { params: Promise.resolve({ id: 'PTW-ORD-003' }) },
      );
      await patchAdminOrderStatusRoute(
        new Request('https://patawi.test/api/admin/orders/PTW-ORD-003/status', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({ status: 'Diproses' }),
        }),
        { params: Promise.resolve({ id: 'PTW-ORD-003' }) },
      );
      const readyRes = await patchAdminOrderStatusRoute(
        new Request('https://patawi.test/api/admin/orders/PTW-ORD-003/status', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({ status: 'Siap Diambil' }),
        }),
        { params: Promise.resolve({ id: 'PTW-ORD-003' }) },
      );
      expect(readyRes.status).toBe(200);
      expect(
        state.notificationLogs.some(
          (n) => n.order_id === 'PTW-ORD-003' && n.template_key === 'order_ready_pickup',
        ),
      ).toBe(true);
    });

    it('supports injectable whatsappAdapter and requireAdminFn in admin-orders service', async () => {
      const sendSpy = vi.fn().mockResolvedValue({
        driver: 'mock_preview',
        recipient: '6281777776666',
        status: 'mock_preview',
        logId: 'log-custom',
      });
      const adapter: WhatsappAdapter = { driver: 'mock_preview', send: sendSpy };

      const result = await updateAdminOrderStatus(
        'PTW-ORD-003',
        {
          status: 'Baru',
          confirmManualPayment: true,
          note: 'Bukti pembayaran diverifikasi manual',
        },
        {
          sql: simSql,
          whatsappAdapter: adapter,
          requireAdminFn: async () => ({
            id: USER_ADMIN,
            email: 'admin@patawi.id',
            fullName: 'Admin Patawi',
            phoneWa: '6281111111111',
            role: 'admin',
            memberStatus: 'none',
            memberTier: 'regular',
            businessName: null,
          }),
        },
      );
      expect(result.status).toBe('Baru');
      expect(result.paymentStatus).toBe('paid');
      expect(sendSpy).toHaveBeenCalledTimes(1);
      expect(sendSpy.mock.calls[0][0].templateKey).toBe('order_paid');
    });
  });

  describe('Products CRUD, BUG-04 Optimistic Locking & Soft Delete', () => {
    it('GET /api/admin/products returns non-deleted products, variants, categories, and roastLevels', async () => {
      authAs(USER_ADMIN);
      const res = await getAdminProductsRoute(
        new Request('https://patawi.test/api/admin/products', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.products.map((p: { id: string }) => p.id)).toEqual([
        'fijne-arabica',
        'mazzel-blend',
      ]);
      expect(body.products.every((p: { deletedAt: string | null }) => p.deletedAt === null)).toBe(
        true,
      );
      expect(body.categories).toHaveLength(2);
      expect(body.roastLevels).toHaveLength(2);

      const withDeletedRes = await getAdminProductsRoute(
        new Request('https://patawi.test/api/admin/products?includeDeleted=true', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(withDeletedRes.status).toBe(200);
      const withDeletedBody = await withDeletedRes.json();
      const archivedViaRoute = withDeletedBody.products.find(
        (p: { id: string }) => p.id === 'archived-kopi',
      );
      expect(archivedViaRoute?.deletedAt).toBe('2026-12-01T00:00:00.000Z');

      const withDeleted = await listAdminProducts(
        { includeDeleted: true },
        { sql: simSql, actor: { id: USER_ADMIN, email: 'admin@patawi.id', fullName: 'Admin Patawi', phoneWa: null, role: 'admin', memberStatus: 'none', memberTier: 'regular', businessName: null } },
      );
      const archived = withDeleted.products.find((p) => p.id === 'archived-kopi');
      expect(archived?.deletedAt).toBe('2026-12-01T00:00:00.000Z');
    });

    it('POST /api/admin/products creates product with stock=0 and rejects any stock key with 400', async () => {
      authAs(USER_ADMIN);

      const badStockRes = await postAdminProductsRoute(
        new Request('https://patawi.test/api/admin/products', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            id: 'kopi-baru',
            categoryId: 'arabica',
            roastId: 'medium',
            name: 'Kopi Baru',
            imageUrl: '/img/fijne.svg',
            variants: [
              {
                sku: 'PTW-NEW-200',
                sizeGrams: 200,
                weightGrams: 240,
                priceRegular: 90000,
                priceMember: 75000,
                stock: 99,
              },
            ],
          }),
        }),
      );
      expect(badStockRes.status).toBe(400);

      const okRes = await postAdminProductsRoute(
        new Request('https://patawi.test/api/admin/products', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            id: 'kopi-baru',
            categoryId: 'arabica',
            roastId: 'medium',
            name: 'Kopi Baru',
            description: 'Deskripsi baru',
            tastingNotes: 'Cokelat',
            imageUrl: '/img/fijne.svg',
            isActive: true,
            variants: [
              {
                sku: 'PTW-NEW-200',
                sizeGrams: 200,
                weightGrams: 240,
                priceRegular: 90000,
                priceMember: 75000,
                isActive: true,
              },
            ],
          }),
        }),
      );
      expect(okRes.status).toBe(201);
      const okBody = await okRes.json();
      expect(okBody.product.id).toBe('kopi-baru');
      expect(okBody.product.version).toBe(1);
      expect(okBody.product.variants[0].stock).toBe(0);

      const dupRes = await postAdminProductsRoute(
        new Request('https://patawi.test/api/admin/products', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            id: 'kopi-baru',
            categoryId: 'arabica',
            roastId: 'medium',
            name: 'Kopi Baru Duplikat',
            imageUrl: '/img/fijne.svg',
            variants: [
              {
                sku: 'PTW-NEW-999',
                sizeGrams: 200,
                weightGrams: 240,
                priceRegular: 90000,
                priceMember: 75000,
              },
            ],
          }),
        }),
      );
      expect(dupRes.status).toBe(409);
    });

    it('PUT /api/admin/products rejects stock key with 400, preserves live stock, increments version, and returns 409 on stale version', async () => {
      authAs(USER_ADMIN);

      const withStockBodyRes = await putAdminProductsRoute(
        new Request('https://patawi.test/api/admin/products', {
          method: 'PUT',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            id: 'fijne-arabica',
            categoryId: 'arabica',
            roastId: 'medium',
            name: 'Fijne Arabica Edited',
            imageUrl: '/img/fijne.svg',
            isActive: true,
            version: 1,
            variants: [
              {
                id: VARIANT_FIJ_200,
                sku: 'PTW-FIJ-200',
                sizeGrams: 200,
                weightGrams: 240,
                priceRegular: 88000,
                priceMember: 74000,
                isActive: true,
                stock: 500,
              },
            ],
          }),
        }),
      );
      expect(withStockBodyRes.status).toBe(400);
      expect(state.variants.find((v) => v.id === VARIANT_FIJ_200)?.stock).toBe(20);

      // Simulate a concurrent checkout decrementing VARIANT_FIJ_200 stock from 20 -> 17 while admin edits.
      state.variants.find((v) => v.id === VARIANT_FIJ_200)!.stock = 17;

      const updateRes = await putAdminProductsRoute(
        new Request('https://patawi.test/api/admin/products', {
          method: 'PUT',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            id: 'fijne-arabica',
            categoryId: 'arabica',
            roastId: 'medium',
            name: 'Fijne Arabica Reserve',
            description: 'Batch terbaru',
            tastingNotes: 'Gula aren, aprikot',
            imageUrl: '/img/fijne.svg',
            isActive: true,
            version: 1,
            variants: [
              {
                id: VARIANT_FIJ_200,
                sku: 'PTW-FIJ-200',
                sizeGrams: 200,
                weightGrams: 240,
                priceRegular: 88000,
                priceMember: 74000,
                isActive: true,
                version: 1,
              },
              {
                id: VARIANT_FIJ_500,
                sku: 'PTW-FIJ-500',
                sizeGrams: 500,
                weightGrams: 560,
                priceRegular: 199000,
                priceMember: 168000,
                isActive: true,
                version: 1,
              },
            ],
          }),
        }),
      );
      expect(updateRes.status).toBe(200);
      const updated = await updateRes.json();
      expect(updated.product.version).toBe(2);
      expect(updated.product.name).toBe('Fijne Arabica Reserve');
      const v200 = updated.product.variants.find(
        (v: { id: string }) => v.id === VARIANT_FIJ_200,
      );
      expect(v200.priceRegular).toBe(88000);
      expect(v200.stock).toBe(17);
      expect(v200.version).toBe(2);

      // Stale version: 1 must return 409 Conflict.
      const staleRes = await putAdminProductsRoute(
        new Request('https://patawi.test/api/admin/products', {
          method: 'PUT',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            id: 'fijne-arabica',
            categoryId: 'arabica',
            roastId: 'medium',
            name: 'Stale Overwrite',
            imageUrl: '/img/fijne.svg',
            isActive: true,
            version: 1,
            variants: [
              {
                id: VARIANT_FIJ_200,
                sku: 'PTW-FIJ-200',
                sizeGrams: 200,
                weightGrams: 240,
                priceRegular: 80000,
                priceMember: 70000,
                isActive: true,
              },
            ],
          }),
        }),
      );
      expect(staleRes.status).toBe(409);
      expect(state.products.find((p) => p.id === 'fijne-arabica')?.name).toBe(
        'Fijne Arabica Reserve',
      );

      const missingVersionRes = await putAdminProductsRoute(
        new Request('https://patawi.test/api/admin/products', {
          method: 'PUT',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            id: 'fijne-arabica',
            categoryId: 'arabica',
            roastId: 'medium',
            name: 'Tanpa Versi',
            imageUrl: '/img/fijne.svg',
            variants: [
              {
                id: VARIANT_FIJ_200,
                sku: 'PTW-FIJ-200',
                sizeGrams: 200,
                weightGrams: 240,
                priceRegular: 88000,
                priceMember: 74000,
              },
            ],
          }),
        }),
      );
      expect(missingVersionRes.status).toBe(400);
    });

    it('DELETE /api/admin/products/[id] soft deletes, returns 404 when missing, and preserves order_items', async () => {
      authAs(USER_ADMIN);

      const missingRes = await deleteAdminProductRoute(
        new Request('https://patawi.test/api/admin/products/non-existent', {
          method: 'DELETE',
          headers: { authorization: 'Bearer admin-jwt' },
        }),
        { params: Promise.resolve({ id: 'non-existent' }) },
      );
      expect(missingRes.status).toBe(404);

      const delRes = await deleteAdminProductRoute(
        new Request('https://patawi.test/api/admin/products/mazzel-blend', {
          method: 'DELETE',
          headers: { authorization: 'Bearer admin-jwt' },
        }),
        { params: Promise.resolve({ id: 'mazzel-blend' }) },
      );
      expect(delRes.status).toBe(200);
      const delBody = await delRes.json();
      expect(delBody.id).toBe('mazzel-blend');
      expect(delBody.isActive).toBe(false);
      expect(typeof delBody.deletedAt).toBe('string');

      const archived = state.products.find((p) => p.id === 'mazzel-blend');
      expect(archived?.is_active).toBe(false);
      expect(archived?.deleted_at).not.toBeNull();
      expect(
        state.orderItems.some((item) => item.product_id === 'mazzel-blend'),
      ).toBe(true);

      const publicCatalog = await getPublicCatalog({ sql: simSql });
      expect(publicCatalog.products.some((p) => p.id === 'mazzel-blend')).toBe(
        false,
      );

      // Second delete returns 404 since deleted_at is already set.
      const repeatRes = await deleteAdminProductRoute(
        new Request('https://patawi.test/api/admin/products/mazzel-blend', {
          method: 'DELETE',
          headers: { authorization: 'Bearer admin-jwt' },
        }),
        { params: Promise.resolve({ id: 'mazzel-blend' }) },
      );
      expect(repeatRes.status).toBe(404);
    });
  });

  describe('Delta Stock Ledger (/api/admin/variants/[id]/stock & /api/admin/stock-movements)', () => {
    it('PATCH /api/admin/variants/[id]/stock adjusts atomically, rejects negative balance with 409, and writes stock_movements', async () => {
      authAs(USER_ADMIN);

      const missingRes = await patchAdminVariantStockRoute(
        new Request(`https://patawi.test/api/admin/variants/${VARIANT_MISSING}/stock`, {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            delta: 5,
            reason: 'admin_adjust',
            note: 'Cek varian',
          }),
        }),
        { params: Promise.resolve({ id: VARIANT_MISSING }) },
      );
      expect(missingRes.status).toBe(404);

      const negativeRes = await patchAdminVariantStockRoute(
        new Request(`https://patawi.test/api/admin/variants/${VARIANT_MAZ_200}/stock`, {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            delta: -10,
            reason: 'admin_adjust',
            note: 'Stok kurang',
          }),
        }),
        { params: Promise.resolve({ id: VARIANT_MAZ_200 }) },
      );
      expect(negativeRes.status).toBe(409);
      expect(state.variants.find((v) => v.id === VARIANT_MAZ_200)?.stock).toBe(3);

      const okRes = await patchAdminVariantStockRoute(
        new Request(`https://patawi.test/api/admin/variants/${VARIANT_MAZ_200}/stock`, {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            delta: 7,
            reason: 'admin_adjust',
            note: 'Roast batch #12',
          }),
        }),
        { params: Promise.resolve({ id: VARIANT_MAZ_200 }) },
      );
      expect(okRes.status).toBe(200);
      const okBody = await okRes.json();
      expect(okBody.variant.stock).toBe(10);
      expect(okBody.movement).toMatchObject({
        variantId: VARIANT_MAZ_200,
        delta: 7,
        balanceAfter: 10,
        reason: 'admin_adjust',
        note: 'Roast batch #12',
        actorId: USER_ADMIN,
      });

      const directRes = await adjustVariantStock(
        VARIANT_MAZ_200,
        { delta: -2, reason: 'admin_adjust', note: 'Sample cupping' },
        {
          sql: simSql,
          requireAdminFn: async () => ({
            id: USER_OWNER,
            email: 'owner@patawi.id',
            fullName: 'Owner Patawi',
            phoneWa: '6281111111112',
            role: 'owner',
            memberStatus: 'none',
            memberTier: 'regular',
            businessName: null,
          }),
        },
      );
      expect(directRes.variant.stock).toBe(8);
      expect(directRes.movement.actorId).toBe(USER_OWNER);
    });

    it('GET /api/admin/stock-movements returns joined ledger with microsecond keyset cursor', async () => {
      authAs(USER_ADMIN);

      const page1Res = await getAdminStockMovementsRoute(
        new Request('https://patawi.test/api/admin/stock-movements?limit=2', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(page1Res.status).toBe(200);
      const page1 = await page1Res.json();
      expect(page1.items.map((m: { id: string }) => m.id)).toEqual([MOV_3, MOV_2]);
      expect(page1.items[0]).toMatchObject({
        id: MOV_3,
        sku: 'PTW-FIJ-200',
        productName: 'Fijne Arabica',
        actorEmail: 'admin@patawi.id',
      });
      expect(decodeKeysetCursor(page1.nextCursor)).toEqual({
        createdAt: '2026-12-08T10:00:00.123456Z',
        id: MOV_2,
      });

      const page2Res = await getAdminStockMovementsRoute(
        new Request(
          `https://patawi.test/api/admin/stock-movements?limit=2&cursor=${encodeURIComponent(page1.nextCursor)}`,
          { headers: { authorization: 'Bearer admin-jwt' } },
        ),
      );
      expect(page2Res.status).toBe(200);
      const page2 = await page2Res.json();
      expect(page2.items.map((m: { id: string }) => m.id)).toEqual([MOV_1]);
      expect(page2.nextCursor).toBeNull();

      const filteredRes = await getAdminStockMovementsRoute(
        new Request(
          `https://patawi.test/api/admin/stock-movements?variantId=${VARIANT_FIJ_200}&reason=admin_adjust`,
          { headers: { authorization: 'Bearer admin-jwt' } },
        ),
      );
      expect(filteredRes.status).toBe(200);
      expect(
        (await filteredRes.json()).items.map((m: { id: string }) => m.id),
      ).toEqual([MOV_3]);

      const nonUuidCursor = Buffer.from(
        JSON.stringify({ createdAt: '2026-12-08T10:00:00Z', id: 'PTW-ORD-001' }),
        'utf8',
      ).toString('base64url');
      const badCursorRes = await getAdminStockMovementsRoute(
        new Request(
          `https://patawi.test/api/admin/stock-movements?cursor=${encodeURIComponent(nonUuidCursor)}`,
          { headers: { authorization: 'Bearer admin-jwt' } },
        ),
      );
      expect(badCursorRes.status).toBe(400);
    });
  });

  describe('Members, Settings & Beta Logs', () => {
    it('GET /api/admin/members filters by memberStatus and PATCH /api/admin/members/[id] activates/suspends', async () => {
      authAs(USER_ADMIN);

      const listRes = await getAdminMembersRoute(
        new Request('https://patawi.test/api/admin/members?memberStatus=pending', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(listRes.status).toBe(200);
      const listBody = await listRes.json();
      expect(listBody.items.map((m: { id: string }) => m.id)).toEqual([USER_PENDING]);

      const approveRes = await patchAdminMemberRoute(
        new Request(`https://patawi.test/api/admin/members/${USER_PENDING}`, {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            memberStatus: 'active',
            memberTier: 'wholesale',
          }),
        }),
        { params: Promise.resolve({ id: USER_PENDING }) },
      );
      expect(approveRes.status).toBe(200);
      const approveBody = await approveRes.json();
      expect(approveBody.member).toMatchObject({
        id: USER_PENDING,
        memberStatus: 'active',
        memberTier: 'wholesale',
        approvedBy: USER_ADMIN,
      });
      expect(typeof approveBody.member.approvedAt).toBe('string');

      const suspendRes = await patchAdminMemberRoute(
        new Request(`https://patawi.test/api/admin/members/${USER_ACTIVE}`, {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({ memberStatus: 'suspended' }),
        }),
        { params: Promise.resolve({ id: USER_ACTIVE }) },
      );
      expect(suspendRes.status).toBe(200);
      expect((await suspendRes.json()).member.memberStatus).toBe('suspended');

      const badStatusRes = await patchAdminMemberRoute(
        new Request(`https://patawi.test/api/admin/members/${USER_ACTIVE}`, {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({ memberStatus: 'none' }),
        }),
        { params: Promise.resolve({ id: USER_ACTIVE }) },
      );
      expect(badStatusRes.status).toBe(400);

      const badIdRes = await patchAdminMemberRoute(
        new Request('https://patawi.test/api/admin/members/not-a-uuid', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({ memberStatus: 'active' }),
        }),
        { params: Promise.resolve({ id: 'not-a-uuid' }) },
      );
      expect(badIdRes.status).toBe(400);
    });

    it('GET/PATCH /api/admin/settings reads and updates store_status, payment_config, and shipping_config', async () => {
      authAs(USER_ADMIN);

      const getRes = await getAdminSettingsRoute(
        new Request('https://patawi.test/api/admin/settings', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(getRes.status).toBe(200);
      const initial = await getRes.json();
      expect(initial.storeStatus.is_open).toBe(true);

      const patchRes = await patchAdminSettingsRoute(
        new Request('https://patawi.test/api/admin/settings', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            storeStatus: {
              is_open: false,
              closed_message: 'Sedang full roasting hingga besok pagi.',
            },
            paymentConfig: {
              allow_cod_pickup: false,
              payment_expiry_minutes: 45,
            },
          }),
        }),
      );
      expect(patchRes.status).toBe(200);
      const updated = await patchRes.json();
      expect(updated.storeStatus).toEqual({
        is_open: false,
        closed_message: 'Sedang full roasting hingga besok pagi.',
      });
      expect(updated.paymentConfig).toEqual({
        allow_cod_pickup: false,
        payment_expiry_minutes: 45,
      });

      const badShippingRes = await patchAdminSettingsRoute(
        new Request('https://patawi.test/api/admin/settings', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            shippingConfig: { invalid: true },
          }),
        }),
      );
      expect(badShippingRes.status).toBe(400);

      const extraKeyShippingRes = await patchAdminSettingsRoute(
        new Request('https://patawi.test/api/admin/settings', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            shippingConfig: {
              origin_city: 'Purwokerto Utara',
              extraField: 'should-fail-strict',
              methods: {
                self_pickup: { enabled: true, label: 'Self Pick-up', flat_fee: 0 },
                in_house: {
                  enabled: true,
                  label: 'Kurir',
                  flat_fee: 10000,
                  areas: ['53111'],
                },
                expedition: {
                  enabled: true,
                  label: 'Ekspedisi',
                  base_per_kg: 12000,
                  area_rates_per_kg: { jateng: 14000 },
                },
              },
            },
          }),
        }),
      );
      expect(extraKeyShippingRes.status).toBe(400);

      const trimmedShippingRes = await patchAdminSettingsRoute(
        new Request('https://patawi.test/api/admin/settings', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({
            shippingConfig: {
              origin_city: '  Purwokerto Selatan  ',
              methods: {
                self_pickup: {
                  enabled: true,
                  label: '  Self Pick-up  ',
                  flat_fee: 0,
                },
                in_house: {
                  enabled: true,
                  label: 'Kurir',
                  flat_fee: 10000,
                  areas: [' 53111 '],
                },
                expedition: {
                  enabled: true,
                  label: 'Ekspedisi',
                  base_per_kg: 12000,
                  area_rates_per_kg: { jateng: 14000 },
                },
              },
            },
          }),
        }),
      );
      expect(trimmedShippingRes.status).toBe(200);
      const trimmedSettings = await trimmedShippingRes.json();
      expect(trimmedSettings.shippingConfig.origin_city).toBe(
        'Purwokerto Selatan',
      );
      expect(trimmedSettings.shippingConfig.methods.self_pickup.label).toBe(
        'Self Pick-up',
      );
      expect(trimmedSettings.shippingConfig.methods.in_house.areas).toEqual([
        '53111',
      ]);

      const emptyPatchRes = await patchAdminSettingsRoute(
        new Request('https://patawi.test/api/admin/settings', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer admin-jwt',
          },
          body: JSON.stringify({}),
        }),
      );
      expect(emptyPatchRes.status).toBe(400);
    });

    it('GET /api/admin/beta-logs returns logs in staging and 404 when APP_ENV === production', async () => {
      authAs(USER_ADMIN);

      const stagingRes = await getAdminBetaLogsRoute(
        new Request('https://patawi.test/api/admin/beta-logs', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(stagingRes.status).toBe(200);
      const stagingBody = await stagingRes.json();
      expect(stagingBody.items).toHaveLength(1);
      expect(stagingBody.items[0].templateKey).toBe('order_paid');

      process.env = { ...originalEnv, ...VALID_PROD_ENV };
      const prodRes = await getAdminBetaLogsRoute(
        new Request('https://patawi.id/api/admin/beta-logs', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(prodRes.status).toBe(404);
    });
  });
});
