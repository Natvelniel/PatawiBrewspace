import postgres from 'postgres';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getSqlMock,
  createServerClientMock,
  cookiesMock,
  getUserMock,
  getSessionMock,
} = vi.hoisted(() => ({
  getSqlMock: vi.fn(),
  createServerClientMock: vi.fn(),
  cookiesMock: vi.fn(),
  getUserMock: vi.fn(),
  getSessionMock: vi.fn(),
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

import { GET as getMeOrdersRoute } from '@/app/api/me/orders/route';
import { POST as postMemberRequestRoute } from '@/app/api/me/member-request/route';
import { GET as getMeRoute } from '@/app/api/me/route';
import { AuthError, requireAdmin, requireUser } from '@/lib/auth/guards';
import {
  createSupabaseServerClient,
  getVerifiedAuthActor,
} from '@/lib/auth/supabase-server';
import {
  decodeKeysetCursor,
  encodeKeysetCursor,
} from '@/lib/services/member';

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

const USER_CUSTOMER = '99999999-9999-4999-8999-999999999901';
const USER_PENDING = '99999999-9999-4999-8999-999999999902';
const USER_ACTIVE = '99999999-9999-4999-8999-999999999903';
const USER_SUSPENDED = '99999999-9999-4999-8999-999999999904';
const USER_ADMIN = '99999999-9999-4999-8999-999999999998';
const USER_OWNER = '99999999-9999-4999-8999-999999999999';
const USER_MISSING_PROFILE = '99999999-9999-4999-8999-999999999404';

interface SimUserProfile {
  id: string;
  email: string;
  full_name: string;
  phone_wa: string | null;
  role: 'customer' | 'admin' | 'owner';
  member_status: 'none' | 'pending' | 'active' | 'suspended';
  member_tier: string;
  business_name: string | null;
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

interface SimState {
  userProfiles: SimUserProfile[];
  orders: SimOrder[];
  orderItems: SimOrderItem[];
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

function makeOrder(
  id: string,
  userId: string,
  createdAt: string,
  grandTotal: number,
): SimOrder {
  return {
    id,
    user_id: userId,
    customer_name: 'Pelanggan Uji',
    customer_wa: '6281234567890',
    shipping_method: 'self_pickup',
    shipping_address: '',
    shipping_area_code: null,
    courier_name: null,
    tracking_number: null,
    is_member_pricing: false,
    subtotal: grandTotal,
    shipping_cost: 0,
    discount_total: 0,
    grand_total: grandTotal,
    status: 'Baru',
    payment_status: 'paid',
    payment_provider: 'simulator',
    payment_ref: `SIM-${id}`,
    payment_url: null,
    expires_at: null,
    paid_at: createdAt,
    note: '',
    cancel_reason: null,
    created_at: createdAt,
    updated_at: createdAt,
  };
}

function createSeededState(): SimState {
  return {
    userProfiles: [
      {
        id: USER_CUSTOMER,
        email: 'customer@example.com',
        full_name: 'Budi Santoso',
        phone_wa: null,
        role: 'customer',
        member_status: 'none',
        member_tier: 'regular',
        business_name: null,
      },
      {
        id: USER_PENDING,
        email: 'pending@example.com',
        full_name: 'Kedai Pending',
        phone_wa: '6281200001111',
        role: 'customer',
        member_status: 'pending',
        member_tier: 'regular',
        business_name: 'Kedai Kopi Lama',
      },
      {
        id: USER_ACTIVE,
        email: 'active@example.com',
        full_name: 'Kedai Aktif',
        phone_wa: '6281200002222',
        role: 'customer',
        member_status: 'active',
        member_tier: 'wholesale',
        business_name: 'Kedai Maju Jaya',
      },
      {
        id: USER_SUSPENDED,
        email: 'suspended@example.com',
        full_name: 'Kedai Ditangguhkan',
        phone_wa: '6281200003333',
        role: 'customer',
        member_status: 'suspended',
        member_tier: 'wholesale',
        business_name: 'Kedai Beku',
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
      },
    ],
    orders: [
      makeOrder('PTW-001', USER_CUSTOMER, '2026-12-01T10:00:00.000Z', 85000),
      // Identical timestamp on PTW-002 and PTW-003 to exercise (created_at, id) tie-breaking.
      makeOrder('PTW-002', USER_CUSTOMER, '2026-12-02T10:00:00.000Z', 90000),
      makeOrder('PTW-003', USER_CUSTOMER, '2026-12-02T10:00:00.000Z', 95000),
      makeOrder('PTW-004', USER_CUSTOMER, '2026-12-03T10:00:00.000Z', 100000),
      makeOrder('PTW-005', USER_CUSTOMER, '2026-12-04T10:00:00.000Z', 105000),
      makeOrder('PTW-OTHER', USER_ACTIVE, '2026-12-05T10:00:00.000Z', 200000),
    ],
    orderItems: [
      {
        id: 'oi-1',
        order_id: 'PTW-001',
        product_id: 'fijne-arabica',
        variant_id: '11111111-1111-4111-8111-000000000001',
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 200,
        grind_profile: 'Biji Utuh',
        qty: 1,
        unit_price: 85000,
        line_total: 85000,
      },
      {
        id: 'oi-2',
        order_id: 'PTW-002',
        product_id: 'fijne-arabica',
        variant_id: '11111111-1111-4111-8111-000000000001',
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 200,
        grind_profile: 'Giling Halus',
        qty: 1,
        unit_price: 90000,
        line_total: 90000,
      },
      {
        id: 'oi-3',
        order_id: 'PTW-003',
        product_id: 'mazzel-blend',
        variant_id: '11111111-1111-4111-8111-000000000004',
        product_name_snapshot: 'Mazzel Blend',
        size_grams_snapshot: 200,
        grind_profile: 'Giling Medium',
        qty: 1,
        unit_price: 95000,
        line_total: 95000,
      },
      {
        id: 'oi-4',
        order_id: 'PTW-004',
        product_id: 'mazzel-blend',
        variant_id: '11111111-1111-4111-8111-000000000004',
        product_name_snapshot: 'Mazzel Blend',
        size_grams_snapshot: 200,
        grind_profile: 'Biji Utuh',
        qty: 1,
        unit_price: 100000,
        line_total: 100000,
      },
      {
        id: 'oi-5',
        order_id: 'PTW-005',
        product_id: 'fijne-arabica',
        variant_id: '11111111-1111-4111-8111-000000000001',
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 200,
        grind_profile: 'Giling Kasar',
        qty: 1,
        unit_price: 105000,
        line_total: 105000,
      },
      {
        id: 'oi-other',
        order_id: 'PTW-OTHER',
        product_id: 'fijne-arabica',
        variant_id: '11111111-1111-4111-8111-000000000001',
        product_name_snapshot: 'Fijne Arabica',
        size_grams_snapshot: 500,
        grind_profile: 'Biji Utuh',
        qty: 2,
        unit_price: 100000,
        line_total: 200000,
      },
    ],
    queryLog: [],
  };
}

function createSimSql(state: SimState): postgres.Sql {
  function runQuery<T>(strings: TemplateStringsArray, values: unknown[]): Promise<T> {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim();
    const upper = query.toUpperCase();
    state.queryLog.push(query);

    if (upper.includes('FROM PUBLIC.USER_PROFILES')) {
      const userId = String(values[0]);
      const found = state.userProfiles.find((u) => u.id === userId);
      return Promise.resolve((found ? [{ ...found }] : []) as unknown as T);
    }

    if (upper.startsWith('UPDATE PUBLIC.USER_PROFILES')) {
      const [phoneWa, businessName, fullName, userId] = values as [
        string,
        string,
        string | null,
        string,
      ];
      const idx = state.userProfiles.findIndex(
        (u) =>
          u.id === String(userId) &&
          (u.member_status === 'none' || u.member_status === 'pending'),
      );
      if (idx === -1) {
        return Promise.resolve([] as unknown as T);
      }
      const current = state.userProfiles[idx];
      const updated: SimUserProfile = {
        ...current,
        phone_wa: phoneWa,
        business_name: businessName,
        full_name: fullName ?? current.full_name,
        member_status: 'pending',
      };
      state.userProfiles[idx] = updated;
      return Promise.resolve([{ ...updated }] as unknown as T);
    }

    if (upper.includes('FROM PUBLIC.ORDERS')) {
      const hasCursor = upper.includes('(CREATED_AT, ID) <');
      const hasCursorCol = upper.includes('CURSOR_CREATED_AT');
      const userId = String(values[0]);
      const cursorCreatedAt = hasCursor ? String(values[1]) : null;
      const cursorId = hasCursor ? String(values[2]) : null;
      const limit = Number(hasCursor ? values[3] : values[1]);

      const sorted = state.orders
        .filter((o) => o.user_id === userId)
        .filter((o) => {
          if (!hasCursor || !cursorCreatedAt || !cursorId) return true;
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
        .slice(0, limit)
        .map((o) => ({
          ...o,
          // Simulate postgres.js truncating timestamptz microseconds when parsed to JS Date.
          created_at: new Date(o.created_at),
          ...(hasCursorCol ? { cursor_created_at: o.created_at } : {}),
        }));

      return Promise.resolve(sorted as unknown as T);
    }

    if (upper.includes('FROM PUBLIC.ORDER_ITEMS')) {
      const rawParam = values[0] as { value?: string[] } | string[];
      const orderIds = Array.isArray(rawParam)
        ? rawParam
        : Array.isArray(rawParam?.value)
          ? rawParam.value
          : [];
      const rows = state.orderItems
        .filter((item) => orderIds.includes(item.order_id))
        .map((item) => ({ ...item }));
      return Promise.resolve(rows as unknown as T);
    }

    throw new Error(`Unsupported simulated SQL query: ${query}`);
  }

  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) =>
    runQuery(strings, values)) as unknown as postgres.Sql;

  (sql as unknown as { array: (val: unknown[]) => { value: unknown[] } }).array = (
    val: unknown[],
  ) => ({ value: val });

  (
    sql as unknown as {
      begin: <R>(fn: (tx: postgres.Sql) => Promise<R>) => Promise<R>;
    }
  ).begin = async <R>(fn: (tx: postgres.Sql) => Promise<R>) => fn(sql);

  return sql;
}

describe('Task 7: Auth SSR Helpers, RBAC Guards & /api/me/*', () => {
  let state: SimState;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv, ...VALID_STAGING_ENV };
    state = createSeededState();
    const simSql = createSimSql(state);
    getSqlMock.mockReturnValue(simSql);

    getUserMock.mockReset();
    getSessionMock.mockReset();
    cookiesMock.mockReset();
    createServerClientMock.mockReset();

    cookiesMock.mockResolvedValue({
      getAll: () => [],
      set: vi.fn(),
    });

    createServerClientMock.mockImplementation(() => ({
      auth: {
        getUser: getUserMock,
        getSession: getSessionMock,
      },
    }));
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.clearAllMocks();
  });

  describe('supabase-server SSR helpers', () => {
    it('returns null without calling Supabase when neither sb-* cookie nor Bearer token is present', async () => {
      const req = new Request('https://patawi-beta.vercel.app/api/me');
      const actor = await getVerifiedAuthActor(req);
      expect(actor).toBeNull();
      expect(createServerClientMock).not.toHaveBeenCalled();
      expect(getUserMock).not.toHaveBeenCalled();
      expect(getSessionMock).not.toHaveBeenCalled();
    });

    it('verifies Authorization: Bearer <jwt> via supabase.auth.getUser(token) and never calls getSession()', async () => {
      getUserMock.mockResolvedValue({
        data: {
          user: {
            id: USER_CUSTOMER,
            email_confirmed_at: '2026-12-01T00:00:00.000Z',
            // Client-controlled metadata must never grant admin or member status.
            user_metadata: { role: 'admin', member_status: 'active' },
          },
        },
        error: null,
      });

      const req = new Request('https://patawi-beta.vercel.app/api/me', {
        headers: { authorization: 'Bearer jwt-token-123' },
      });
      const actor = await getVerifiedAuthActor(req);

      expect(actor).toEqual({
        userId: USER_CUSTOMER,
        emailConfirmed: true,
      });
      expect(getUserMock).toHaveBeenCalledTimes(1);
      expect(getUserMock).toHaveBeenCalledWith('jwt-token-123');
      expect(getSessionMock).not.toHaveBeenCalled();
    });

    it('verifies sb-* cookie session via supabase.auth.getUser() using Next.js cookies() when no Request is passed', async () => {
      cookiesMock.mockResolvedValue({
        getAll: () => [{ name: 'sb-proj-auth-token', value: 'cookie-val' }],
        set: vi.fn(),
      });
      getUserMock.mockResolvedValue({
        data: {
          user: {
            id: USER_ADMIN,
            email_confirmed_at: '2026-12-01T00:00:00.000Z',
          },
        },
        error: null,
      });

      const client = await createSupabaseServerClient();
      expect(client).toBeDefined();

      const actor = await getVerifiedAuthActor();
      expect(actor).toEqual({
        userId: USER_ADMIN,
        emailConfirmed: true,
      });
      expect(getUserMock).toHaveBeenCalledWith();
      expect(getSessionMock).not.toHaveBeenCalled();
    });
  });

  describe('RBAC guards (requireUser & requireAdmin)', () => {
    it('throws 401 AuthError when unauthenticated', async () => {
      const req = new Request('https://patawi-beta.vercel.app/api/me');
      await expect(requireUser(req)).rejects.toMatchObject({
        name: 'AuthError',
        statusCode: 401,
      });
    });

    it('throws 403 AuthError when email is not confirmed', async () => {
      getUserMock.mockResolvedValue({
        data: {
          user: {
            id: USER_CUSTOMER,
            email_confirmed_at: null,
          },
        },
        error: null,
      });

      const req = new Request('https://patawi-beta.vercel.app/api/me', {
        headers: { authorization: 'Bearer unconfirmed-jwt' },
      });
      await expect(requireUser(req)).rejects.toMatchObject({
        name: 'AuthError',
        statusCode: 403,
      });
    });

    it('throws 403 AuthError when public.user_profiles row is missing', async () => {
      getUserMock.mockResolvedValue({
        data: {
          user: {
            id: USER_MISSING_PROFILE,
            email_confirmed_at: '2026-12-01T00:00:00.000Z',
          },
        },
        error: null,
      });

      const req = new Request('https://patawi-beta.vercel.app/api/me', {
        headers: { authorization: 'Bearer orphan-jwt' },
      });
      await expect(requireUser(req)).rejects.toMatchObject({
        name: 'AuthError',
        statusCode: 403,
      });
    });

    it('requireAdmin rejects customer with 403 even if user_metadata claims admin, and allows admin & owner', async () => {
      getUserMock.mockResolvedValueOnce({
        data: {
          user: {
            id: USER_CUSTOMER,
            email_confirmed_at: '2026-12-01T00:00:00.000Z',
            user_metadata: { role: 'admin', member_status: 'active' },
          },
        },
        error: null,
      });

      const customerReq = new Request('https://patawi-beta.vercel.app/api/admin', {
        headers: { authorization: 'Bearer customer-jwt' },
      });
      await expect(requireAdmin(customerReq)).rejects.toBeInstanceOf(AuthError);

      getUserMock.mockResolvedValueOnce({
        data: {
          user: {
            id: USER_CUSTOMER,
            email_confirmed_at: '2026-12-01T00:00:00.000Z',
            user_metadata: { role: 'admin' },
          },
        },
        error: null,
      });
      await expect(requireAdmin(customerReq)).rejects.toMatchObject({
        statusCode: 403,
      });

      getUserMock.mockResolvedValueOnce({
        data: {
          user: {
            id: USER_ADMIN,
            email_confirmed_at: '2026-12-01T00:00:00.000Z',
          },
        },
        error: null,
      });
      const adminProfile = await requireAdmin(
        new Request('https://patawi-beta.vercel.app/api/admin', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(adminProfile.role).toBe('admin');

      getUserMock.mockResolvedValueOnce({
        data: {
          user: {
            id: USER_OWNER,
            email_confirmed_at: '2026-12-01T00:00:00.000Z',
          },
        },
        error: null,
      });
      const ownerProfile = await requireAdmin(
        new Request('https://patawi-beta.vercel.app/api/admin', {
          headers: { authorization: 'Bearer owner-jwt' },
        }),
      );
      expect(ownerProfile.role).toBe('owner');
    });
  });

  describe('GET /api/me', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await getMeRoute(
        new Request('https://patawi-beta.vercel.app/api/me'),
      );
      expect(res.status).toBe(401);
      expect(res.headers.get('cache-control')).toBe('no-store');
    });

    it('returns 200 with Postgres user_profiles data (ignoring user_metadata)', async () => {
      getUserMock.mockResolvedValue({
        data: {
          user: {
            id: USER_CUSTOMER,
            email_confirmed_at: '2026-12-01T00:00:00.000Z',
            user_metadata: { role: 'owner', member_status: 'active' },
          },
        },
        error: null,
      });

      const res = await getMeRoute(
        new Request('https://patawi-beta.vercel.app/api/me', {
          headers: { authorization: 'Bearer customer-jwt' },
        }),
      );
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      const body = await res.json();
      expect(body).toEqual({
        id: USER_CUSTOMER,
        email: 'customer@example.com',
        fullName: 'Budi Santoso',
        phoneWa: null,
        role: 'customer',
        memberStatus: 'none',
        memberTier: 'regular',
        businessName: null,
        emailConfirmed: true,
      });
    });
  });

  describe('GET /api/me/orders', () => {
    function authAs(userId: string) {
      getUserMock.mockResolvedValue({
        data: {
          user: {
            id: userId,
            email_confirmed_at: '2026-12-01T00:00:00.000Z',
          },
        },
        error: null,
      });
    }

    it('returns 401 for unauthenticated requests and 403 for unconfirmed emails', async () => {
      const resUnauth = await getMeOrdersRoute(
        new Request('https://patawi-beta.vercel.app/api/me/orders'),
      );
      expect(resUnauth.status).toBe(401);

      getUserMock.mockResolvedValue({
        data: {
          user: {
            id: USER_CUSTOMER,
            email_confirmed_at: null,
          },
        },
        error: null,
      });
      const resUnconfirmed = await getMeOrdersRoute(
        new Request('https://patawi-beta.vercel.app/api/me/orders', {
          headers: { authorization: 'Bearer unconfirmed-jwt' },
        }),
      );
      expect(resUnconfirmed.status).toBe(403);
    });

    it('paginates with (created_at, id) cursor without N+1 queries and excludes other users orders', async () => {
      authAs(USER_CUSTOMER);
      state.queryLog = [];

      const page1Res = await getMeOrdersRoute(
        new Request('https://patawi-beta.vercel.app/api/me/orders?limit=2', {
          headers: { authorization: 'Bearer customer-jwt' },
        }),
      );
      expect(page1Res.status).toBe(200);
      const page1 = await page1Res.json();
      expect(page1.items.map((o: { id: string }) => o.id)).toEqual([
        'PTW-005',
        'PTW-004',
      ]);
      expect(page1.items[0].items).toHaveLength(1);
      expect(page1.items[1].items).toHaveLength(1);
      expect(typeof page1.nextCursor).toBe('string');

      // Ensure order_items were fetched in a single batch query rather than once per order.
      const itemQueries = state.queryLog.filter((q) =>
        q.toUpperCase().includes('FROM PUBLIC.ORDER_ITEMS'),
      );
      expect(itemQueries).toHaveLength(1);

      const page2Res = await getMeOrdersRoute(
        new Request(
          `https://patawi-beta.vercel.app/api/me/orders?limit=2&cursor=${encodeURIComponent(page1.nextCursor)}`,
          { headers: { authorization: 'Bearer customer-jwt' } },
        ),
      );
      expect(page2Res.status).toBe(200);
      const page2 = await page2Res.json();
      expect(page2.items.map((o: { id: string }) => o.id)).toEqual([
        'PTW-003',
        'PTW-002',
      ]);
      expect(typeof page2.nextCursor).toBe('string');

      const page3Res = await getMeOrdersRoute(
        new Request(
          `https://patawi-beta.vercel.app/api/me/orders?limit=2&cursor=${encodeURIComponent(page2.nextCursor)}`,
          { headers: { authorization: 'Bearer customer-jwt' } },
        ),
      );
      expect(page3Res.status).toBe(200);
      const page3 = await page3Res.json();
      expect(page3.items.map((o: { id: string }) => o.id)).toEqual(['PTW-001']);
      expect(page3.nextCursor).toBeNull();
    });

    it('preserves sub-millisecond Postgres microseconds in keyset cursor across pages', async () => {
      authAs(USER_CUSTOMER);
      // Both orders share millisecond .123 but differ in microseconds; truncating to .123Z would skip PTW-US-2.
      state.orders = [
        makeOrder('PTW-US-1', USER_CUSTOMER, '2026-12-06T10:00:00.123456Z', 90000),
        makeOrder('PTW-US-2', USER_CUSTOMER, '2026-12-06T10:00:00.123100Z', 85000),
      ];

      const page1Res = await getMeOrdersRoute(
        new Request('https://patawi-beta.vercel.app/api/me/orders?limit=1', {
          headers: { authorization: 'Bearer customer-jwt' },
        }),
      );
      expect(page1Res.status).toBe(200);
      const page1 = await page1Res.json();
      expect(page1.items.map((o: { id: string }) => o.id)).toEqual(['PTW-US-1']);
      expect(decodeKeysetCursor(page1.nextCursor)).toEqual({
        createdAt: '2026-12-06T10:00:00.123456Z',
        id: 'PTW-US-1',
      });

      const page2Res = await getMeOrdersRoute(
        new Request(
          `https://patawi-beta.vercel.app/api/me/orders?limit=1&cursor=${encodeURIComponent(page1.nextCursor)}`,
          { headers: { authorization: 'Bearer customer-jwt' } },
        ),
      );
      expect(page2Res.status).toBe(200);
      const page2 = await page2Res.json();
      expect(page2.items.map((o: { id: string }) => o.id)).toEqual(['PTW-US-2']);
      expect(page2.nextCursor).toBeNull();
    });

    it('returns empty items and skips order_items query when user has no orders', async () => {
      authAs(USER_ADMIN);
      state.queryLog = [];

      const res = await getMeOrdersRoute(
        new Request('https://patawi-beta.vercel.app/api/me/orders', {
          headers: { authorization: 'Bearer admin-jwt' },
        }),
      );
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ items: [], nextCursor: null });
      expect(
        state.queryLog.some((q) => q.toUpperCase().includes('FROM PUBLIC.ORDER_ITEMS')),
      ).toBe(false);
    });

    it('rejects invalid limit and malformed cursor with 400', async () => {
      authAs(USER_CUSTOMER);

      for (const badLimit of ['0', '-1', '51', 'abc', '1.5']) {
        const res = await getMeOrdersRoute(
          new Request(
            `https://patawi-beta.vercel.app/api/me/orders?limit=${badLimit}`,
            { headers: { authorization: 'Bearer customer-jwt' } },
          ),
        );
        expect(res.status).toBe(400);
      }

      const badJsonCursor = Buffer.from('{"foo":"bar"}', 'utf8').toString(
        'base64url',
      );
      const badDateCursor = encodeKeysetCursor('not-a-date', 'PTW-001');
      const yearOnlyCursor = encodeKeysetCursor('2026', 'PTW-001');
      const yearMonthCursor = encodeKeysetCursor('2026-12', 'PTW-001');
      const dateOnlyCursor = encodeKeysetCursor('2026-12-01', 'PTW-001');
      const missingTzCursor = encodeKeysetCursor(
        '2026-12-01T10:00:00',
        'PTW-001',
      );
      const invalidCalDateCursor = encodeKeysetCursor(
        '2026-02-30T10:00:00Z',
        'PTW-001',
      );

      for (const badCursor of [
        'not-valid-base64!',
        badJsonCursor,
        badDateCursor,
        yearOnlyCursor,
        yearMonthCursor,
        dateOnlyCursor,
        missingTzCursor,
        invalidCalDateCursor,
      ]) {
        const res = await getMeOrdersRoute(
          new Request(
            `https://patawi-beta.vercel.app/api/me/orders?cursor=${encodeURIComponent(badCursor)}`,
            { headers: { authorization: 'Bearer customer-jwt' } },
          ),
        );
        expect(res.status).toBe(400);
      }

      const validOffsetCursor = encodeKeysetCursor(
        '2026-12-01T17:00:00+07:00',
        'PTW-001',
      );
      expect(decodeKeysetCursor(validOffsetCursor)).toEqual({
        createdAt: '2026-12-01T17:00:00+07:00',
        id: 'PTW-001',
      });
    });
  });

  describe('POST /api/me/member-request', () => {
    function authAs(userId: string) {
      getUserMock.mockResolvedValue({
        data: {
          user: {
            id: userId,
            email_confirmed_at: '2026-12-01T00:00:00.000Z',
          },
        },
        error: null,
      });
    }

    it('returns 401 when unauthenticated', async () => {
      const res = await postMemberRequestRoute(
        new Request('https://patawi-beta.vercel.app/api/me/member-request', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            businessName: 'Kedai Patawi',
            phoneWa: '081234567890',
          }),
        }),
      );
      expect(res.status).toBe(401);
    });

    it('normalizes phoneWa to 628..., forces member_status = pending, and returns updated profile', async () => {
      authAs(USER_CUSTOMER);

      const res = await postMemberRequestRoute(
        new Request('https://patawi-beta.vercel.app/api/me/member-request', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer customer-jwt',
          },
          body: JSON.stringify({
            businessName: 'Kedai Kopi Nusantara',
            phoneWa: '0812-3456-7890',
            fullName: 'Budi Pemilik Kedai',
          }),
        }),
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({
        id: USER_CUSTOMER,
        fullName: 'Budi Pemilik Kedai',
        phoneWa: '6281234567890',
        businessName: 'Kedai Kopi Nusantara',
        memberStatus: 'pending',
        role: 'customer',
      });
    });

    it('rejects unknown escalation fields like memberStatus: active with 400', async () => {
      authAs(USER_CUSTOMER);

      const res = await postMemberRequestRoute(
        new Request('https://patawi-beta.vercel.app/api/me/member-request', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer customer-jwt',
          },
          body: JSON.stringify({
            businessName: 'Kedai Kopi',
            phoneWa: '081234567890',
            memberStatus: 'active',
          }),
        }),
      );

      expect(res.status).toBe(400);
      const profile = state.userProfiles.find((u) => u.id === USER_CUSTOMER);
      expect(profile?.member_status).toBe('none');
    });

    it('rejects suspended members with 403 and active members with 409', async () => {
      authAs(USER_SUSPENDED);
      const suspendedRes = await postMemberRequestRoute(
        new Request('https://patawi-beta.vercel.app/api/me/member-request', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer suspended-jwt',
          },
          body: JSON.stringify({
            businessName: 'Kedai Beku Baru',
            phoneWa: '081234567890',
          }),
        }),
      );
      expect(suspendedRes.status).toBe(403);

      authAs(USER_ACTIVE);
      const activeRes = await postMemberRequestRoute(
        new Request('https://patawi-beta.vercel.app/api/me/member-request', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer active-jwt',
          },
          body: JSON.stringify({
            businessName: 'Kedai Maju Jaya',
            phoneWa: '081234567890',
          }),
        }),
      );
      expect(activeRes.status).toBe(409);
    });

    it('allows pending members to update business details while staying pending and rejects invalid JSON', async () => {
      authAs(USER_PENDING);
      const pendingRes = await postMemberRequestRoute(
        new Request('https://patawi-beta.vercel.app/api/me/member-request', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer pending-jwt',
          },
          body: JSON.stringify({
            businessName: 'Kedai Kopi Baru',
            phoneWa: '+62 813-9999-0000',
          }),
        }),
      );
      expect(pendingRes.status).toBe(200);
      expect(await pendingRes.json()).toMatchObject({
        id: USER_PENDING,
        businessName: 'Kedai Kopi Baru',
        phoneWa: '6281399990000',
        memberStatus: 'pending',
      });

      const badJsonRes = await postMemberRequestRoute(
        new Request('https://patawi-beta.vercel.app/api/me/member-request', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer pending-jwt',
          },
          body: '{broken-json',
        }),
      );
      expect(badJsonRes.status).toBe(400);
    });
  });
});
