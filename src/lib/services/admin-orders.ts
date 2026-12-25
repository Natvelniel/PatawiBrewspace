import { z } from 'zod';
import type { WhatsappAdapter } from '@/lib/adapters/whatsapp';
import {
  resolveAdminActor,
  type AdminActorDeps,
  type UserProfileRow,
} from '@/lib/auth/guards';
import { getServerEnv, type ServerEnv } from '@/lib/config/env';
import { getSql } from '@/lib/db/client';
import {
  resolvePaymentConfig,
  resolveStoreStatusFailClosed,
} from '@/lib/services/catalog';
import {
  decodeKeysetCursor,
  encodeKeysetCursor,
  isStrictIsoTimestamptz,
  MemberServiceError,
  parseKeysetLimit,
} from '@/lib/services/member';
import {
  mapOrderDetail,
  mapOrderItemRow,
  mapStatusLogRow,
  transitionOrderStatus,
  type OrderItemRow,
  type OrderRow,
  type OrderStatusLogRow,
} from '@/lib/services/order-state';
import {
  escapeLikePattern,
  parseJsonSetting,
  ServiceHttpError,
  toIsoString,
} from '@/lib/services/request-context';
import type {
  AdminMemberDto,
  AdminOverviewDto,
  AdminSettingsResponse,
  LowStockVariantDto,
  MemberStatus,
  NotificationChannel,
  NotificationLogDto,
  NotificationStatus,
  OrderDetail,
  OrderItemDetail,
  OrderStatus,
  OrderStatusLogDto,
  ShippingConfigDto,
} from '@/lib/types/domain';
import {
  memberApprovalSchema,
  orderStatusUpdateSchema,
  shippingConfigUpdateSchema,
  storeSettingsUpdateSchema,
} from '@/lib/validators/admin';
import {
  memberStatusSchema,
  orderStatusSchema,
} from '@/lib/validators/common';

const DATE_ONLY_REGEX = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
const uuidParamSchema = z.string().uuid();

export class AdminOrderError extends ServiceHttpError {
  constructor(statusCode: number, message: string, issues?: z.ZodIssue[]) {
    super(statusCode, message, issues);
    this.name = 'AdminOrderError';
  }
}

export interface AdminOrdersDeps extends AdminActorDeps {
  whatsappAdapter?: WhatsappAdapter;
  env?: ServerEnv;
  now?: () => Date;
}

type OrderPageRow = OrderRow & {
  cursor_created_at?: string | null;
};

type AdminUserRow = UserProfileRow & {
  approved_by: string | null;
  approved_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
};

interface NotificationLogRow {
  id: string;
  order_id: string | null;
  channel: NotificationChannel;
  driver: string;
  recipient: string;
  template_key: string;
  message_body: string;
  status: NotificationStatus;
  metadata: unknown;
  created_at: string | Date;
  cursor_created_at?: string | null;
}

function isValidCalendarDateOnly(value: string): boolean {
  if (!DATE_ONLY_REGEX.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function parseDateFilterBound(
  raw: string | null,
  bound: 'start' | 'end',
): string | null {
  if (raw === null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (isValidCalendarDateOnly(trimmed)) {
    return bound === 'start'
      ? `${trimmed}T00:00:00.000+07:00`
      : `${trimmed}T23:59:59.999999+07:00`;
  }

  if (isStrictIsoTimestamptz(trimmed)) {
    return trimmed;
  }

  throw new AdminOrderError(
    400,
    'Format filter tanggal tidak valid. Gunakan YYYY-MM-DD atau ISO-8601.',
  );
}

function getJakartaDayBounds(now: Date): { startIso: string; endIso: string } {
  const datePart = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return {
    startIso: `${datePart}T00:00:00.000+07:00`,
    endIso: `${datePart}T23:59:59.999999+07:00`,
  };
}

function mapAdminMemberRow(row: AdminUserRow): AdminMemberDto {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name ?? '',
    phoneWa: row.phone_wa ?? null,
    role: row.role,
    memberStatus: row.member_status,
    memberTier: row.member_tier,
    businessName: row.business_name ?? null,
    approvedBy: row.approved_by ?? null,
    approvedAt: toIsoString(row.approved_at),
    createdAt: toIsoString(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIsoString(row.updated_at) ?? new Date().toISOString(),
  };
}

function mapNotificationLogRow(row: NotificationLogRow): NotificationLogDto {
  return {
    id: row.id,
    orderId: row.order_id,
    channel: row.channel,
    driver: row.driver,
    recipient: row.recipient,
    templateKey: row.template_key,
    messageBody: row.message_body,
    status: row.status,
    metadata: parseJsonSetting<Record<string, unknown>>(row.metadata) ?? {},
    createdAt: toIsoString(row.created_at) ?? new Date().toISOString(),
  };
}

export async function getAdminOverview(
  deps?: AdminOrdersDeps,
): Promise<AdminOverviewDto> {
  await resolveAdminActor(deps);
  const sql = deps?.sql ?? getSql();
  const { startIso, endIso } = getJakartaDayBounds(
    (deps?.now ?? (() => new Date()))(),
  );

  const [orderAggRows, memberAggRows, lowStockRows, settingRows] =
    await Promise.all([
      sql<
        {
          pending_orders_count: string | number;
          processing_orders_count: string | number;
          today_order_count: string | number;
          today_paid_revenue: string | number;
        }[]
      >`
        SELECT
          COUNT(*) FILTER (WHERE status IN ('Menunggu Pembayaran', 'Baru')) AS pending_orders_count,
          COUNT(*) FILTER (WHERE status IN ('Diproses', 'Siap Diambil', 'Dikirim')) AS processing_orders_count,
          COUNT(*) FILTER (WHERE created_at >= ${startIso}::timestamptz AND created_at <= ${endIso}::timestamptz) AS today_order_count,
          COALESCE(
            SUM(grand_total) FILTER (
              WHERE payment_status = 'paid'
                AND status NOT IN ('Dibatalkan', 'Kedaluwarsa')
                AND COALESCE(paid_at, created_at) >= ${startIso}::timestamptz
                AND COALESCE(paid_at, created_at) <= ${endIso}::timestamptz
            ),
            0
          ) AS today_paid_revenue
        FROM public.orders
      `,
      sql<{ count: string | number }[]>`
        SELECT COUNT(*) AS count
        FROM public.user_profiles
        WHERE member_status = 'pending'
      `,
      sql<
        {
          id: string;
          product_id: string;
          product_name: string;
          sku: string;
          size_grams: number;
          stock: number;
        }[]
      >`
        SELECT
          pv.id,
          pv.product_id,
          p.name AS product_name,
          pv.sku,
          pv.size_grams,
          pv.stock
        FROM public.product_variants pv
        INNER JOIN public.products p ON p.id = pv.product_id
        WHERE pv.stock <= 5
          AND pv.is_active = true
          AND p.is_active = true
          AND p.deleted_at IS NULL
        ORDER BY pv.stock ASC, p.name ASC, pv.size_grams ASC
      `,
      sql<{ key: string; value: unknown }[]>`
        SELECT key, value
        FROM public.store_settings
        WHERE key = 'store_status'
      `,
    ]);

  const orderAgg = orderAggRows[0];
  const lowStockVariants: LowStockVariantDto[] = lowStockRows.map((row) => ({
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    sku: row.sku,
    sizeGrams: Number(row.size_grams),
    stock: Number(row.stock),
  }));

  return {
    pendingOrdersCount: Number(orderAgg?.pending_orders_count ?? 0),
    processingOrdersCount: Number(orderAgg?.processing_orders_count ?? 0),
    pendingMembersCount: Number(memberAggRows[0]?.count ?? 0),
    lowStockVariants,
    todayOrderCount: Number(orderAgg?.today_order_count ?? 0),
    todayPaidRevenue: Number(orderAgg?.today_paid_revenue ?? 0),
    storeStatus: resolveStoreStatusFailClosed(settingRows[0]?.value),
  };
}

export async function listAdminOrders(
  request: Request,
  deps?: AdminOrdersDeps,
): Promise<{ items: OrderDetail[]; nextCursor: string | null }> {
  await resolveAdminActor(deps);
  const url = new URL(request.url);

  const rawStatus = url.searchParams.get('status')?.trim() ?? '';
  let statusFilter: OrderStatus | null = null;
  if (rawStatus) {
    const parsedStatus = orderStatusSchema.safeParse(rawStatus);
    if (!parsedStatus.success) {
      throw new AdminOrderError(400, 'Filter status pesanan tidak valid.');
    }
    statusFilter = parsedStatus.data;
  }

  const rawSearch = url.searchParams.get('q')?.trim() ?? '';
  if (rawSearch.length > 120) {
    throw new AdminOrderError(400, 'Kata kunci pencarian maksimal 120 karakter.');
  }
  const searchPattern = rawSearch
    ? `%${escapeLikePattern(rawSearch)}%`
    : null;

  const fromIso = parseDateFilterBound(url.searchParams.get('from'), 'start');
  const toIso = parseDateFilterBound(url.searchParams.get('to'), 'end');
  if (fromIso && toIso && Date.parse(fromIso) > Date.parse(toIso)) {
    throw new AdminOrderError(
      400,
      'Rentang tanggal tidak valid: from tidak boleh melebihi to.',
    );
  }

  let limit: number;
  let cursor: { createdAt: string; id: string } | null = null;
  try {
    limit = parseKeysetLimit(url.searchParams.get('limit'), 20, 100);
    const rawCursor = url.searchParams.get('cursor');
    if (rawCursor !== null && rawCursor !== '') {
      cursor = decodeKeysetCursor(rawCursor);
    }
  } catch (err) {
    if (err instanceof MemberServiceError) {
      throw new AdminOrderError(err.statusCode, err.message);
    }
    throw err;
  }

  const sql = deps?.sql ?? getSql();
  const orderRows = await sql<OrderPageRow[]>`
    SELECT
      id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
      shipping_area_code, courier_name, tracking_number, is_member_pricing,
      subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
      payment_provider, payment_ref, payment_url, expires_at, paid_at, note,
      cancel_reason, created_at, updated_at,
      fulfillment_type, courier_service, customer_email, destination_city, postal_code,
      is_guest, voucher_code, ready_for_delivery, handed_over_at, picked_up_at,
      delivered_at, assigned_courier_id, pickup_pin, ppn_amount, courier_commission, qr_string,
      to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_created_at
    FROM public.orders
    WHERE (${statusFilter}::text IS NULL OR status = ${statusFilter}::text)
      AND (
        ${searchPattern}::text IS NULL
        OR id ILIKE ${searchPattern}::text ESCAPE '\\'
        OR customer_name ILIKE ${searchPattern}::text ESCAPE '\\'
        OR customer_wa ILIKE ${searchPattern}::text ESCAPE '\\'
      )
      AND (${fromIso}::timestamptz IS NULL OR created_at >= ${fromIso}::timestamptz)
      AND (${toIso}::timestamptz IS NULL OR created_at <= ${toIso}::timestamptz)
      AND (
        ${cursor?.createdAt ?? null}::timestamptz IS NULL
        OR (created_at, id) < (${cursor?.createdAt ?? null}::timestamptz, ${cursor?.id ?? null}::text)
      )
    ORDER BY created_at DESC, id DESC
    LIMIT ${limit + 1}
  `;

  const hasMore = orderRows.length > limit;
  const pageRows = hasMore ? orderRows.slice(0, limit) : orderRows;
  if (pageRows.length === 0) {
    return { items: [], nextCursor: null };
  }

  const orderIds = pageRows.map((r) => r.id);
  const [itemRows, logRows] = await Promise.all([
    sql<(OrderItemRow & { order_id: string })[]>`
      SELECT
        id, order_id, product_id, variant_id, product_name_snapshot,
        size_grams_snapshot, grind_profile, qty, unit_price, line_total
      FROM public.order_items
      WHERE order_id = ANY(${sql.array(orderIds)}::text[])
      ORDER BY id ASC
    `,
    sql<(OrderStatusLogRow & { order_id: string })[]>`
      SELECT id, order_id, from_status, to_status, note, created_at
      FROM public.order_status_logs
      WHERE order_id = ANY(${sql.array(orderIds)}::text[])
      ORDER BY created_at ASC, id ASC
    `,
  ]);

  const itemsByOrder = new Map<string, OrderItemDetail[]>();
  for (const row of itemRows) {
    const list = itemsByOrder.get(row.order_id) ?? [];
    list.push(mapOrderItemRow(row));
    itemsByOrder.set(row.order_id, list);
  }

  const logsByOrder = new Map<string, OrderStatusLogDto[]>();
  for (const row of logRows) {
    const list = logsByOrder.get(row.order_id) ?? [];
    list.push(mapStatusLogRow(row));
    logsByOrder.set(row.order_id, list);
  }

  const items = pageRows.map((row) =>
    mapOrderDetail(
      row,
      itemsByOrder.get(row.id) ?? [],
      logsByOrder.get(row.id) ?? [],
      deps?.env,
    ),
  );

  const lastRow = pageRows[pageRows.length - 1];
  const lastItem = items[items.length - 1];
  const nextCursor =
    hasMore && lastRow && lastItem
      ? encodeKeysetCursor(
          lastRow.cursor_created_at ?? lastItem.createdAt,
          lastItem.id,
        )
      : null;

  return { items, nextCursor };
}

export async function updateAdminOrderStatus(
  orderId: string,
  rawInput: unknown,
  deps?: AdminOrdersDeps,
): Promise<OrderDetail> {
  const admin = await resolveAdminActor(deps);
  const trimmedOrderId = orderId.trim();
  if (!trimmedOrderId) {
    throw new AdminOrderError(400, 'ID pesanan wajib diisi.');
  }

  const parsed = orderStatusUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminOrderError(
      400,
      parsed.error.issues[0]?.message ?? 'Input perubahan status tidak valid.',
      parsed.error.issues,
    );
  }

  const sql = deps?.sql ?? getSql();
  let explicitPaymentStatus: 'paid' | undefined;
  let effectiveNote = parsed.data.note;

  if (parsed.data.status === 'Baru') {
    const existingRows = await sql<
      { status: string; payment_status: string; payment_provider: string | null }[]
    >`
      SELECT status, payment_status, payment_provider
      FROM public.orders
      WHERE id = ${trimmedOrderId}
      LIMIT 1
    `;
    const existing = existingRows[0];
    if (
      existing &&
      existing.status === 'Menunggu Pembayaran' &&
      existing.payment_status === 'unpaid' &&
      existing.payment_provider !== 'cod_pickup'
    ) {
      if (!parsed.data.confirmManualPayment || !parsed.data.note.trim()) {
        throw new AdminOrderError(
          400,
          'Konfirmasi pembayaran manual wajib mencentang persetujuan dan menyertakan catatan bukti verifikasi.',
        );
      }
      explicitPaymentStatus = 'paid';
      effectiveNote = `[Verifikasi Pembayaran Manual] ${parsed.data.note.trim()}`;
    }
  }

  return transitionOrderStatus(
    {
      orderId: trimmedOrderId,
      toStatus: parsed.data.status,
      actorId: admin.id,
      courierName: parsed.data.courierName,
      trackingNumber: parsed.data.trackingNumber,
      cancelReason: parsed.data.cancelReason,
      note: effectiveNote,
      paymentStatus: explicitPaymentStatus,
    },
    {
      sql: deps?.sql,
      whatsappAdapter: deps?.whatsappAdapter,
      env: deps?.env,
    },
  );
}

export async function listAdminMembers(
  request: Request,
  deps?: AdminOrdersDeps,
): Promise<{ items: AdminMemberDto[] }> {
  await resolveAdminActor(deps);
  const url = new URL(request.url);

  const rawStatus = url.searchParams.get('memberStatus')?.trim() ?? '';
  let statusFilter: MemberStatus | null = null;
  if (rawStatus) {
    const parsedStatus = memberStatusSchema.safeParse(rawStatus);
    if (!parsedStatus.success) {
      throw new AdminOrderError(400, 'Filter memberStatus tidak valid.');
    }
    statusFilter = parsedStatus.data;
  }

  const rawSearch = url.searchParams.get('q')?.trim() ?? '';
  if (rawSearch.length > 120) {
    throw new AdminOrderError(400, 'Kata kunci pencarian maksimal 120 karakter.');
  }
  const searchPattern = rawSearch
    ? `%${escapeLikePattern(rawSearch)}%`
    : null;

  const sql = deps?.sql ?? getSql();
  const rows = await sql<AdminUserRow[]>`
    SELECT
      id, email, full_name, phone_wa, role, member_status, member_tier,
      business_name, approved_by, approved_at, created_at, updated_at
    FROM public.user_profiles
    WHERE (${statusFilter}::text IS NULL OR member_status = ${statusFilter}::text)
      AND (
        ${searchPattern}::text IS NULL
        OR email ILIKE ${searchPattern}::text ESCAPE '\\'
        OR full_name ILIKE ${searchPattern}::text ESCAPE '\\'
        OR COALESCE(business_name, '') ILIKE ${searchPattern}::text ESCAPE '\\'
        OR COALESCE(phone_wa, '') ILIKE ${searchPattern}::text ESCAPE '\\'
      )
    ORDER BY
      CASE
        WHEN member_status = 'pending' THEN 0
        WHEN member_status = 'active' THEN 1
        WHEN member_status = 'suspended' THEN 2
        ELSE 3
      END ASC,
      updated_at DESC,
      created_at DESC
    LIMIT 200
  `;

  return { items: rows.map(mapAdminMemberRow) };
}

export async function updateAdminMemberStatus(
  memberId: string,
  rawInput: unknown,
  deps?: AdminOrdersDeps,
): Promise<AdminMemberDto> {
  const admin = await resolveAdminActor(deps);

  if (!uuidParamSchema.safeParse(memberId).success) {
    throw new AdminOrderError(400, 'ID member tidak valid.');
  }

  const parsed = memberApprovalSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminOrderError(
      400,
      parsed.error.issues[0]?.message ?? 'Data persetujuan member tidak valid.',
      parsed.error.issues,
    );
  }

  if (
    parsed.data.memberStatus !== 'active' &&
    parsed.data.memberStatus !== 'suspended'
  ) {
    throw new AdminOrderError(
      400,
      'Status persetujuan admin hanya boleh active atau suspended.',
    );
  }

  const sql = deps?.sql ?? getSql();
  const updatedRows = await sql<AdminUserRow[]>`
    UPDATE public.user_profiles
    SET member_status = ${parsed.data.memberStatus},
        member_tier = ${parsed.data.memberStatus === 'active' ? parsed.data.memberTier ?? 'member_silver' : 'regular'},
        approved_by = CASE WHEN ${parsed.data.memberStatus}::text = 'active' THEN ${admin.id}::uuid ELSE NULL END,
        approved_at = CASE WHEN ${parsed.data.memberStatus}::text = 'active' THEN now() ELSE NULL END
    WHERE id = ${memberId}::uuid
    RETURNING
      id, email, full_name, phone_wa, role, member_status, member_tier,
      business_name, approved_by, approved_at, created_at, updated_at
  `;

  const updated = updatedRows[0];
  if (!updated) {
    throw new AdminOrderError(404, 'Profil member tidak ditemukan.');
  }

  return mapAdminMemberRow(updated);
}

export async function getAdminSettings(
  deps?: AdminOrdersDeps,
): Promise<AdminSettingsResponse> {
  await resolveAdminActor(deps);
  const sql = deps?.sql ?? getSql();

  const rows = await sql<{ key: string; value: unknown }[]>`
    SELECT key, value
    FROM public.store_settings
    WHERE key IN ('store_status', 'payment_config', 'shipping_config')
  `;

  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  return {
    storeStatus: resolveStoreStatusFailClosed(byKey.get('store_status')),
    paymentConfig: resolvePaymentConfig(byKey.get('payment_config')),
    shippingConfig:
      parseJsonSetting<ShippingConfigDto>(byKey.get('shipping_config')) ?? null,
  };
}

export async function updateAdminSettings(
  rawInput: unknown,
  deps?: AdminOrdersDeps,
): Promise<AdminSettingsResponse> {
  const admin = await resolveAdminActor(deps);

  const parsed = storeSettingsUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminOrderError(
      400,
      parsed.error.issues[0]?.message ?? 'Data pengaturan toko tidak valid.',
      parsed.error.issues,
    );
  }

  const sql = deps?.sql ?? getSql();
  const updates: Array<{ key: string; value: unknown }> = [];
  if (parsed.data.storeStatus !== undefined) {
    updates.push({ key: 'store_status', value: parsed.data.storeStatus });
  }
  if (parsed.data.paymentConfig !== undefined) {
    updates.push({ key: 'payment_config', value: parsed.data.paymentConfig });
  }
  if (parsed.data.shippingConfig !== undefined) {
    const shippingCheck = shippingConfigUpdateSchema.safeParse(
      parsed.data.shippingConfig,
    );
    if (!shippingCheck.success) {
      throw new AdminOrderError(
        400,
        shippingCheck.error.issues[0]?.message ??
          'Konfigurasi ongkos kirim tidak valid.',
        shippingCheck.error.issues,
      );
    }
    updates.push({ key: 'shipping_config', value: shippingCheck.data });
  }

  await sql.begin(async (tx) => {
    for (const entry of updates) {
      await tx`
        INSERT INTO public.store_settings (key, value)
        VALUES (${entry.key}, ${JSON.stringify(entry.value)}::jsonb)
        ON CONFLICT (key) DO UPDATE
        SET value = EXCLUDED.value
      `;
    }
  });

  return getAdminSettings({ sql, actor: admin });
}

export async function listBetaNotificationLogs(
  request: Request,
  deps?: AdminOrdersDeps,
): Promise<{ items: NotificationLogDto[]; nextCursor: string | null }> {
  await resolveAdminActor(deps);

  const env = deps?.env ?? getServerEnv();
  if (env.APP_ENV === 'production') {
    throw new AdminOrderError(404, 'Not found');
  }

  const url = new URL(request.url);
  let limit: number;
  let cursor: { createdAt: string; id: string } | null = null;
  try {
    limit = parseKeysetLimit(url.searchParams.get('limit'), 50, 100);
    const rawCursor = url.searchParams.get('cursor');
    if (rawCursor !== null && rawCursor !== '') {
      cursor = decodeKeysetCursor(rawCursor);
      if (!uuidParamSchema.safeParse(cursor.id).success) {
        throw new AdminOrderError(400, 'Cursor paginasi tidak valid.');
      }
    }
  } catch (err) {
    if (err instanceof MemberServiceError) {
      throw new AdminOrderError(err.statusCode, err.message);
    }
    throw err;
  }

  const sql = deps?.sql ?? getSql();
  const rows = await sql<NotificationLogRow[]>`
    SELECT
      id, order_id, channel, driver, recipient, template_key,
      message_body, status, metadata, created_at,
      to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_created_at
    FROM public.notification_logs
    WHERE (
      ${cursor?.createdAt ?? null}::timestamptz IS NULL
      OR (created_at, id) < (${cursor?.createdAt ?? null}::timestamptz, ${cursor?.id ?? null}::uuid)
    )
    ORDER BY created_at DESC, id DESC
    LIMIT ${limit + 1}
  `;

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const items = pageRows.map(mapNotificationLogRow);
  const lastRow = pageRows[pageRows.length - 1];
  const lastItem = items[items.length - 1];
  const nextCursor =
    hasMore && lastRow && lastItem
      ? encodeKeysetCursor(
          lastRow.cursor_created_at ?? lastItem.createdAt,
          lastItem.id,
        )
      : null;

  return { items, nextCursor };
}
