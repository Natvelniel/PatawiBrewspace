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
  GrindProfile,
  OrderDetail,
  OrderItemDetail,
  UserAddressDto,
  UserProfileDto,
} from '@/lib/types/domain';
import { memberRequestInputSchema } from '@/lib/validators/checkout';
import {
  addressIdSchema,
  createAddressInputSchema,
  updateAddressInputSchema,
  updateProfileInputSchema,
} from '@/lib/validators/profile';
import type { z } from 'zod';

const MAX_SAVED_ADDRESSES = 5;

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
      id, email, full_name, phone_wa, role, member_status, member_tier, business_name,
      loyalty_points, avatar_url, default_grind, default_courier,
      courier_vehicle, courier_plate, courier_status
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

interface UserAddressRow {
  id: string;
  user_id: string;
  label: string;
  recipient_name: string;
  recipient_wa: string;
  address: string;
  city: string;
  postal_code: string;
  delivery_note: string;
  is_default: boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapUserAddressRow(row: UserAddressRow): UserAddressDto {
  return {
    id: row.id,
    label: row.label,
    recipientName: row.recipient_name,
    recipientWa: row.recipient_wa,
    address: row.address,
    city: row.city,
    postalCode: row.postal_code ?? '',
    deliveryNote: row.delivery_note ?? '',
    isDefault: Boolean(row.is_default),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
    updatedAt:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row.updated_at),
  };
}

/**
 * Update editable fields on the authenticated user's own profile.
 * Never modifies role, email, member_status, or member_tier.
 */
export async function updateMyProfile(
  request: Request,
  deps?: MemberServiceDeps,
): Promise<UserProfileDto> {
  const profile = await requireUser(request, deps);

  const body = await parseJsonBody(request);
  if (!body.ok) {
    throw new MemberServiceError(400, body.error);
  }

  const parsed = updateProfileInputSchema.safeParse(body.data);
  if (!parsed.success) {
    throw new MemberServiceError(
      400,
      parsed.error.issues[0]?.message ?? 'Data profil tidak valid.',
      parsed.error.issues,
    );
  }

  const d = parsed.data;
  const sql = deps?.sql ?? getSql();

  const hasFullName = d.fullName !== undefined;
  const hasPhoneWa = d.phoneWa !== undefined;
  const hasBusinessName = d.businessName !== undefined;
  const hasDefaultGrind = d.defaultGrind !== undefined;
  const hasDefaultCourier = d.defaultCourier !== undefined;

  const updatedRows = await sql<UserProfileRow[]>`
    UPDATE public.user_profiles
    SET
      full_name = CASE WHEN ${hasFullName} THEN ${d.fullName ?? ''} ELSE full_name END,
      phone_wa = CASE WHEN ${hasPhoneWa} THEN ${d.phoneWa ?? null} ELSE phone_wa END,
      business_name = CASE WHEN ${hasBusinessName} THEN ${d.businessName ?? null} ELSE business_name END,
      default_grind = CASE WHEN ${hasDefaultGrind} THEN ${d.defaultGrind ?? null}::text ELSE default_grind END,
      default_courier = CASE WHEN ${hasDefaultCourier} THEN ${d.defaultCourier ?? null}::text ELSE default_courier END
    WHERE id = ${profile.id}::uuid
    RETURNING
      id, email, full_name, phone_wa, role, member_status, member_tier, business_name,
      loyalty_points, avatar_url, default_grind, default_courier,
      courier_vehicle, courier_plate, courier_status
  `;

  const updated = updatedRows[0];
  if (!updated) {
    throw new MemberServiceError(404, 'Profil pengguna tidak ditemukan.');
  }

  return mapUserProfileRow(updated, true);
}

/**
 * List saved delivery addresses for the authenticated user (default first).
 */
export async function listMyAddresses(
  request: Request,
  deps?: MemberServiceDeps,
): Promise<UserAddressDto[]> {
  const profile = await requireUser(request, deps);
  const sql = deps?.sql ?? getSql();

  const rows = await sql<UserAddressRow[]>`
    SELECT
      id, user_id, label, recipient_name, recipient_wa, address, city,
      postal_code, delivery_note, is_default, created_at, updated_at
    FROM public.user_addresses
    WHERE user_id = ${profile.id}::uuid
    ORDER BY is_default DESC, updated_at DESC, created_at DESC
  `;

  return rows.map(mapUserAddressRow);
}

/**
 * Create a new saved address (up to MAX_SAVED_ADDRESSES per user).
 * Serialized on the user's profile row so max count and single-default index stay atomic.
 */
export async function createMyAddress(
  request: Request,
  deps?: MemberServiceDeps,
): Promise<UserAddressDto> {
  const profile = await requireUser(request, deps);

  const body = await parseJsonBody(request);
  if (!body.ok) {
    throw new MemberServiceError(400, body.error);
  }

  const parsed = createAddressInputSchema.safeParse(body.data);
  if (!parsed.success) {
    throw new MemberServiceError(
      400,
      parsed.error.issues[0]?.message ?? 'Data alamat tidak valid.',
      parsed.error.issues,
    );
  }

  const d = parsed.data;
  const sql = deps?.sql ?? getSql();

  return sql.begin(async (rawTx) => {
    const tx = rawTx as unknown as typeof sql;
    await tx`
      SELECT id FROM public.user_profiles
      WHERE id = ${profile.id}::uuid
      FOR UPDATE
    `;

    const countRows = await tx<{ cnt: string | number }[]>`
      SELECT count(*)::int AS cnt
      FROM public.user_addresses
      WHERE user_id = ${profile.id}::uuid
    `;
    const count = Number(countRows[0]?.cnt ?? 0);
    if (count >= MAX_SAVED_ADDRESSES) {
      throw new MemberServiceError(
        400,
        `Maksimal ${MAX_SAVED_ADDRESSES} alamat tersimpan per akun. Hapus salah satu alamat terlebih dahulu.`,
      );
    }

    const shouldBeDefault = count === 0 || Boolean(d.isDefault);
    if (shouldBeDefault) {
      await tx`
        UPDATE public.user_addresses
        SET is_default = false
        WHERE user_id = ${profile.id}::uuid AND is_default = true
      `;
    }

    const insertedRows = await tx<UserAddressRow[]>`
      INSERT INTO public.user_addresses (
        user_id, label, recipient_name, recipient_wa, address, city,
        postal_code, delivery_note, is_default
      ) VALUES (
        ${profile.id}::uuid,
        ${d.label},
        ${d.recipientName},
        ${d.recipientWa},
        ${d.address},
        ${d.city},
        ${d.postalCode},
        ${d.deliveryNote},
        ${shouldBeDefault}
      )
      RETURNING
        id, user_id, label, recipient_name, recipient_wa, address, city,
        postal_code, delivery_note, is_default, created_at, updated_at
    `;

    return mapUserAddressRow(insertedRows[0]);
  });
}

/**
 * Update one of the authenticated user's saved addresses.
 */
export async function updateMyAddress(
  request: Request,
  rawId: string,
  deps?: MemberServiceDeps,
): Promise<UserAddressDto> {
  const profile = await requireUser(request, deps);

  const idParsed = addressIdSchema.safeParse(rawId);
  if (!idParsed.success) {
    throw new MemberServiceError(400, 'ID alamat tidak valid.');
  }
  const addressId = idParsed.data;

  const body = await parseJsonBody(request);
  if (!body.ok) {
    throw new MemberServiceError(400, body.error);
  }

  const parsed = updateAddressInputSchema.safeParse(body.data);
  if (!parsed.success) {
    throw new MemberServiceError(
      400,
      parsed.error.issues[0]?.message ?? 'Data alamat tidak valid.',
      parsed.error.issues,
    );
  }

  const d = parsed.data;
  const sql = deps?.sql ?? getSql();

  return sql.begin(async (rawTx) => {
    const tx = rawTx as unknown as typeof sql;
    await tx`
      SELECT id FROM public.user_profiles
      WHERE id = ${profile.id}::uuid
      FOR UPDATE
    `;

    const existingRows = await tx<UserAddressRow[]>`
      SELECT
        id, user_id, label, recipient_name, recipient_wa, address, city,
        postal_code, delivery_note, is_default, created_at, updated_at
      FROM public.user_addresses
      WHERE id = ${addressId}::uuid AND user_id = ${profile.id}::uuid
      LIMIT 1
    `;
    const existing = existingRows[0];
    if (!existing) {
      throw new MemberServiceError(404, 'Alamat tidak ditemukan.');
    }

    if (d.isDefault === true && !existing.is_default) {
      await tx`
        UPDATE public.user_addresses
        SET is_default = false
        WHERE user_id = ${profile.id}::uuid AND is_default = true
      `;
    }

    let nextIsDefault =
      d.isDefault !== undefined ? d.isDefault : existing.is_default;
    if (d.isDefault === false && existing.is_default) {
      // Prevent leaving the user with zero default addresses if others exist.
      const otherRows = await tx<{ id: string }[]>`
        SELECT id FROM public.user_addresses
        WHERE user_id = ${profile.id}::uuid AND id <> ${addressId}::uuid
        ORDER BY updated_at DESC, created_at DESC
        LIMIT 1
      `;
      if (otherRows[0]) {
        await tx`
          UPDATE public.user_addresses
          SET is_default = true
          WHERE id = ${otherRows[0].id}::uuid AND user_id = ${profile.id}::uuid
        `;
      } else {
        nextIsDefault = true;
      }
    }

    const updatedRows = await tx<UserAddressRow[]>`
      UPDATE public.user_addresses
      SET
        label = ${d.label ?? existing.label},
        recipient_name = ${d.recipientName ?? existing.recipient_name},
        recipient_wa = ${d.recipientWa ?? existing.recipient_wa},
        address = ${d.address ?? existing.address},
        city = ${d.city ?? existing.city},
        postal_code = ${d.postalCode ?? existing.postal_code},
        delivery_note = ${d.deliveryNote ?? existing.delivery_note},
        is_default = ${nextIsDefault}
      WHERE id = ${addressId}::uuid AND user_id = ${profile.id}::uuid
      RETURNING
        id, user_id, label, recipient_name, recipient_wa, address, city,
        postal_code, delivery_note, is_default, created_at, updated_at
    `;

    return mapUserAddressRow(updatedRows[0]);
  });
}

/**
 * Delete one of the authenticated user's saved addresses.
 * Promotes the most recent remaining address to default if the deleted row was default.
 */
export async function deleteMyAddress(
  request: Request,
  rawId: string,
  deps?: MemberServiceDeps,
): Promise<{ deletedId: string; promotedDefaultId: string | null }> {
  const profile = await requireUser(request, deps);

  const idParsed = addressIdSchema.safeParse(rawId);
  if (!idParsed.success) {
    throw new MemberServiceError(400, 'ID alamat tidak valid.');
  }
  const addressId = idParsed.data;
  const sql = deps?.sql ?? getSql();

  return sql.begin(async (rawTx) => {
    const tx = rawTx as unknown as typeof sql;
    await tx`
      SELECT id FROM public.user_profiles
      WHERE id = ${profile.id}::uuid
      FOR UPDATE
    `;

    const deletedRows = await tx<{ id: string; is_default: boolean }[]>`
      DELETE FROM public.user_addresses
      WHERE id = ${addressId}::uuid AND user_id = ${profile.id}::uuid
      RETURNING id, is_default
    `;
    const deleted = deletedRows[0];
    if (!deleted) {
      throw new MemberServiceError(404, 'Alamat tidak ditemukan.');
    }

    let promotedDefaultId: string | null = null;
    if (deleted.is_default) {
      const nextRows = await tx<{ id: string }[]>`
        SELECT id
        FROM public.user_addresses
        WHERE user_id = ${profile.id}::uuid
        ORDER BY updated_at DESC, created_at DESC
        LIMIT 1
      `;
      const next = nextRows[0];
      if (next) {
        await tx`
          UPDATE public.user_addresses
          SET is_default = true
          WHERE id = ${next.id}::uuid AND user_id = ${profile.id}::uuid
        `;
        promotedDefaultId = next.id;
      }
    }

    return { deletedId: deleted.id, promotedDefaultId };
  });
}
