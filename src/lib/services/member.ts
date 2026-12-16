import {
  mapUserProfileRow,
  requireUser,
  type AuthGuardDeps,
  type UserProfileRow,
} from '@/lib/auth/guards';
import { getSql } from '@/lib/db/client';
import {
  mapOrderDetail,
  mapOrderItemRow,
  type OrderItemRow,
  type OrderRow,
} from '@/lib/services/order-state';
import { parseJsonBody } from '@/lib/services/request-context';
import type {
  OrderDetail,
  OrderItemDetail,
  UserProfileDto,
} from '@/lib/types/domain';
import { memberRequestInputSchema } from '@/lib/validators/checkout';
import type { z } from 'zod';

const DEFAULT_ORDERS_LIMIT = 10;
const MAX_ORDERS_LIMIT = 50;
const ISO_TIMESTAMPTZ_REGEX =
  /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

export class MemberServiceError extends Error {
  readonly statusCode: number;
  readonly issues?: z.ZodIssue[];

  constructor(statusCode: number, message: string, issues?: z.ZodIssue[]) {
    super(message);
    this.name = 'MemberServiceError';
    this.statusCode = statusCode;
    this.issues = issues;
  }
}

export type MemberServiceDeps = AuthGuardDeps;

export interface OrdersPageResult {
  items: OrderDetail[];
  nextCursor: string | null;
}

export interface KeysetCursorPayload {
  createdAt: string;
  id: string;
}

type OrderPageRow = OrderRow & {
  cursor_created_at?: string | null;
};

export function isStrictIsoTimestamptz(value: string): boolean {
  if (!ISO_TIMESTAMPTZ_REGEX.test(value) || !Number.isFinite(Date.parse(value))) {
    return false;
  }
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

export function encodeKeysetCursor(createdAt: string, id: string): string {
  return Buffer.from(JSON.stringify({ createdAt, id }), 'utf8').toString(
    'base64url',
  );
}

export function decodeKeysetCursor(raw: string): KeysetCursorPayload {
  let parsed: unknown;
  try {
    const json = Buffer.from(raw, 'base64url').toString('utf8');
    // Re-encoding rejects non-canonical base64url strings that silently drop invalid bytes.
    if (!json || Buffer.from(json, 'utf8').toString('base64url') !== raw) {
      throw new Error('Non-canonical cursor');
    }
    parsed = JSON.parse(json);
  } catch {
    throw new MemberServiceError(400, 'Cursor paginasi tidak valid.');
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof (parsed as Partial<KeysetCursorPayload>).createdAt !== 'string' ||
    typeof (parsed as Partial<KeysetCursorPayload>).id !== 'string'
  ) {
    throw new MemberServiceError(400, 'Cursor paginasi tidak valid.');
  }

  const { createdAt, id } = parsed as KeysetCursorPayload;
  if (
    !createdAt.trim() ||
    !id.trim() ||
    id.length > 64 ||
    !isStrictIsoTimestamptz(createdAt)
  ) {
    throw new MemberServiceError(400, 'Cursor paginasi tidak valid.');
  }

  return { createdAt, id };
}

export const encodeOrdersCursor = encodeKeysetCursor;
export const decodeOrdersCursor = decodeKeysetCursor;

export function parseKeysetLimit(
  rawLimit: string | null,
  defaultLimit = DEFAULT_ORDERS_LIMIT,
  maxLimit = MAX_ORDERS_LIMIT,
): number {
  if (rawLimit === null || rawLimit.trim() === '') {
    return defaultLimit;
  }
  const trimmed = rawLimit.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new MemberServiceError(
      400,
      `Parameter limit harus berupa bilangan bulat 1-${maxLimit}.`,
    );
  }
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < 1 || value > maxLimit) {
    throw new MemberServiceError(
      400,
      `Parameter limit harus antara 1 hingga ${maxLimit}.`,
    );
  }
  return value;
}

function parseOrdersLimit(rawLimit: string | null): number {
  return parseKeysetLimit(rawLimit, DEFAULT_ORDERS_LIMIT, MAX_ORDERS_LIMIT);
}

/**
 * Return the authenticated user's profile from Postgres.
 */
export async function getMyProfile(
  request?: Request,
  deps?: MemberServiceDeps,
): Promise<UserProfileDto> {
  return requireUser(request, deps);
}

/**
 * List the authenticated user's orders using (created_at, id) keyset pagination.
 */
export async function getMyOrders(
  request: Request,
  deps?: MemberServiceDeps,
): Promise<OrdersPageResult> {
  const profile = await requireUser(request, deps);
  const url = new URL(request.url);
  const limit = parseOrdersLimit(url.searchParams.get('limit'));
  const rawCursor = url.searchParams.get('cursor');
  const cursor =
    rawCursor !== null && rawCursor !== ''
      ? decodeKeysetCursor(rawCursor)
      : null;

  const sql = deps?.sql ?? getSql();
  const orderRows = cursor
    ? await sql<OrderPageRow[]>`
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
        WHERE user_id = ${profile.id}::uuid
          AND (created_at, id) < (${cursor.createdAt}::timestamptz, ${cursor.id})
        ORDER BY created_at DESC, id DESC
        LIMIT ${limit + 1}
      `
    : await sql<OrderPageRow[]>`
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
        WHERE user_id = ${profile.id}::uuid
        ORDER BY created_at DESC, id DESC
        LIMIT ${limit + 1}
      `;

  const hasMore = orderRows.length > limit;
  const pageRows = hasMore ? orderRows.slice(0, limit) : orderRows;
  if (pageRows.length === 0) {
    return { items: [], nextCursor: null };
  }

  const orderIds = pageRows.map((row) => row.id);
  const itemRows = await sql<(OrderItemRow & { order_id: string })[]>`
    SELECT
      id, order_id, product_id, variant_id, product_name_snapshot,
      size_grams_snapshot, grind_profile, qty, unit_price, line_total
    FROM public.order_items
    WHERE order_id = ANY(${sql.array(orderIds)}::text[])
    ORDER BY id ASC
  `;

  const itemsByOrderId = new Map<string, OrderItemDetail[]>();
  for (const row of itemRows) {
    const existing = itemsByOrderId.get(row.order_id);
    const mapped = mapOrderItemRow(row);
    if (existing) {
      existing.push(mapped);
    } else {
      itemsByOrderId.set(row.order_id, [mapped]);
    }
  }

  const items = pageRows.map((row) =>
    mapOrderDetail(row, itemsByOrderId.get(row.id) ?? []),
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

/**
 * Submit or update a wholesale member upgrade request, forcing member_status = 'pending'.
 */
export async function submitMemberRequest(
  request: Request,
  deps?: MemberServiceDeps,
): Promise<UserProfileDto> {
  const profile = await requireUser(request, deps);

  const body = await parseJsonBody(request);
  if (!body.ok) {
    throw new MemberServiceError(400, body.error);
  }

  const parsed = memberRequestInputSchema.safeParse(body.data);
  if (!parsed.success) {
    throw new MemberServiceError(
      400,
      parsed.error.issues[0]?.message ?? 'Data pengajuan member tidak valid.',
      parsed.error.issues,
    );
  }

  if (profile.memberStatus === 'suspended') {
    throw new MemberServiceError(
      403,
      'Akun member Anda sedang ditangguhkan. Hubungi admin untuk informasi lebih lanjut.',
    );
  }
  if (profile.memberStatus === 'active') {
    throw new MemberServiceError(
      409,
      'Akun Anda sudah berstatus member aktif.',
    );
  }

  const sql = deps?.sql ?? getSql();
  const updatedRows = await sql<UserProfileRow[]>`
    UPDATE public.user_profiles
    SET phone_wa = ${parsed.data.phoneWa},
        business_name = ${parsed.data.businessName},
        full_name = COALESCE(${parsed.data.fullName ?? null}::text, full_name),
        member_status = 'pending'
    WHERE id = ${profile.id}::uuid
      AND member_status IN ('none', 'pending')
    RETURNING
      id, email, full_name, phone_wa, role, member_status, member_tier, business_name
  `;

  const updated = updatedRows[0];
  if (!updated) {
    const currentRows = await sql<UserProfileRow[]>`
      SELECT
        id, email, full_name, phone_wa, role, member_status, member_tier, business_name
      FROM public.user_profiles
      WHERE id = ${profile.id}::uuid
      LIMIT 1
    `;
    const current = currentRows[0];
    if (current?.member_status === 'suspended') {
      throw new MemberServiceError(
        403,
        'Akun member Anda sedang ditangguhkan. Hubungi admin untuk informasi lebih lanjut.',
      );
    }
    if (current?.member_status === 'active') {
      throw new MemberServiceError(
        409,
        'Akun Anda sudah berstatus member aktif.',
      );
    }
    throw new MemberServiceError(409, 'Status pengajuan member tidak dapat diperbarui.');
  }

  return mapUserProfileRow(updated, true);
}
