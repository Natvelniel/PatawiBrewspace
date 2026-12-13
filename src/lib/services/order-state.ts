import crypto from 'node:crypto';
import type postgres from 'postgres';
import { z } from 'zod';
import {
  getPaymentAdapter,
  PaymentSignatureError,
  signSimulatorWebhook,
  type PaymentAdapter,
  type SimulatorWebhookPayload,
} from '@/lib/adapters/payment';
import { getRateLimiter, type RateLimiter } from '@/lib/adapters/ratelimit';
import {
  formatOrderWhatsappMessage,
  getWhatsappAdapter,
  type NotificationLogEntry,
  type WhatsappAdapter,
} from '@/lib/adapters/whatsapp';
import { getServerEnv, type ServerEnv } from '@/lib/config/env';
import { getSql } from '@/lib/db/client';
import type { AuthActor } from '@/lib/services/request-context';
import {
  ALLOWED_TRANSITIONS,
  type GrindProfile,
  type OrderDetail,
  type OrderItemDetail,
  type OrderStatus,
  type OrderStatusLogDto,
  type PaymentStatus,
  type ShippingMethod,
  type StockAdjustReason,
} from '@/lib/types/domain';
import { orderLookupInputSchema } from '@/lib/validators/checkout';

export { ALLOWED_TRANSITIONS };

const STOCK_HOLDING_STATUSES = new Set<OrderStatus>([
  'Menunggu Pembayaran',
  'Baru',
  'Diproses',
  'Siap Diambil',
  'Dikirim',
]);

export const simulatePaymentInputSchema = z
  .object({
    orderId: z.string().trim().min(3, 'ID pesanan wajib diisi').max(64),
    action: z.enum(['paid', 'expired', 'cancel']),
    token: z.string().trim().min(6).max(256).optional(),
    cancelReason: z.string().trim().max(500).optional(),
  })
  .strict();

export type SimulatePaymentInput = z.infer<typeof simulatePaymentInputSchema>;

export class OrderStateError extends Error {
  readonly statusCode: number;
  readonly retryAfterSeconds?: number;

  constructor(
    statusCode: number,
    message: string,
    extra?: { retryAfterSeconds?: number },
  ) {
    super(message);
    this.name = 'OrderStateError';
    this.statusCode = statusCode;
    this.retryAfterSeconds = extra?.retryAfterSeconds;
  }
}

export class InvalidTransitionError extends OrderStateError {
  readonly fromStatus: OrderStatus;
  readonly toStatus: OrderStatus;

  constructor(fromStatus: OrderStatus, toStatus: OrderStatus) {
    super(
      409,
      `Transisi status dari "${fromStatus}" ke "${toStatus}" tidak diizinkan.`,
    );
    this.name = 'InvalidTransitionError';
    this.fromStatus = fromStatus;
    this.toStatus = toStatus;
  }
}

export interface OrderStateDeps {
  sql?: postgres.Sql;
  paymentAdapter?: PaymentAdapter;
  whatsappAdapter?: WhatsappAdapter;
  rateLimiter?: RateLimiter;
  env?: ServerEnv;
  now?: () => Date;
}

export interface TransitionOrderInput {
  orderId: string;
  toStatus: OrderStatus;
  actorId?: string | null;
  courierName?: string;
  trackingNumber?: string;
  cancelReason?: string;
  note?: string;
  paymentStatus?: PaymentStatus;
}

export interface ProcessPaymentWebhookResult {
  duplicate: boolean;
  updated: boolean;
  eventId: string;
  order: OrderDetail;
}

export interface SimulatePaymentResult {
  action: 'paid' | 'expired' | 'cancel';
  order: OrderDetail;
}

export interface ExpireOrdersResult {
  expiredCount: number;
  expiredOrderIds: string[];
}

export interface OrderRow {
  id: string;
  user_id: string | null;
  token_hash?: string;
  customer_name: string;
  customer_wa: string;
  shipping_method: ShippingMethod;
  shipping_address: string;
  shipping_area_code: string | null;
  courier_name: string | null;
  tracking_number: string | null;
  is_member_pricing: boolean;
  subtotal: number;
  shipping_cost: number;
  discount_total: number;
  grand_total: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_provider: string | null;
  payment_ref: string | null;
  payment_url: string | null;
  expires_at: string | Date | null;
  paid_at: string | Date | null;
  note: string;
  cancel_reason: string | null;
  created_at: string | Date;
  updated_at: string | Date;
}

export interface OrderItemRow {
  id: string;
  product_id: string;
  variant_id: string;
  product_name_snapshot: string;
  size_grams_snapshot: number;
  grind_profile: GrindProfile;
  qty: number;
  unit_price: number;
  line_total: number;
}

export interface OrderStatusLogRow {
  id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  note: string;
  created_at: string | Date;
}

function toIsoString(val: string | Date | null | undefined): string | null {
  if (val === null || val === undefined) return null;
  return val instanceof Date ? val.toISOString() : String(val);
}

function hashAccessToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function timingSafeEqualHex(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex.toLowerCase(), 'utf8');
  const b = Buffer.from(bHex.toLowerCase(), 'utf8');
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function readHeader(
  headers: Headers | Record<string, string | undefined> | undefined,
  name: string,
): string | undefined {
  if (!headers) return undefined;
  if (typeof Headers !== 'undefined' && headers instanceof Headers) {
    return headers.get(name) ?? undefined;
  }
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return value;
    }
  }
  return undefined;
}

function resolveCanSimulate(status: OrderStatus, envOverride?: ServerEnv): boolean {
  if (status !== 'Menunggu Pembayaran') return false;
  try {
    const env = envOverride ?? getServerEnv();
    return env.APP_ENV !== 'production' && env.PAYMENT_DRIVER === 'simulator';
  } catch {
    return false;
  }
}

export function mapOrderItemRow(row: OrderItemRow): OrderItemDetail {
  return {
    id: row.id,
    productId: row.product_id,
    variantId: row.variant_id,
    productNameSnapshot: row.product_name_snapshot,
    sizeGramsSnapshot: Number(row.size_grams_snapshot),
    grindProfile: row.grind_profile,
    qty: Number(row.qty),
    unitPrice: Number(row.unit_price),
    lineTotal: Number(row.line_total),
  };
}

export function mapStatusLogRow(row: OrderStatusLogRow): OrderStatusLogDto {
  return {
    id: row.id,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    note: row.note ?? '',
    createdAt: toIsoString(row.created_at) ?? new Date().toISOString(),
  };
}

export function mapOrderDetail(
  row: OrderRow,
  items: OrderItemDetail[],
  statusLogs?: OrderStatusLogDto[],
  envOverride?: ServerEnv,
): OrderDetail {
  return {
    id: row.id,
    userId: row.user_id,
    customerName: row.customer_name,
    customerWa: row.customer_wa,
    shippingMethod: row.shipping_method,
    shippingAddress: row.shipping_address,
    shippingAreaCode: row.shipping_area_code,
    courierName: row.courier_name,
    trackingNumber: row.tracking_number,
    isMemberPricing: Boolean(row.is_member_pricing),
    subtotal: Number(row.subtotal),
    shippingCost: Number(row.shipping_cost),
    discountTotal: Number(row.discount_total),
    grandTotal: Number(row.grand_total),
    status: row.status,
    paymentStatus: row.payment_status,
    paymentProvider: row.payment_provider,
    paymentRef: row.payment_ref,
    paymentUrl: row.payment_url,
    expiresAt: toIsoString(row.expires_at),
    paidAt: toIsoString(row.paid_at),
    note: row.note ?? '',
    cancelReason: row.cancel_reason,
    createdAt: toIsoString(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIsoString(row.updated_at) ?? new Date().toISOString(),
    items,
    ...(statusLogs ? { statusLogs } : {}),
    canSimulate: resolveCanSimulate(row.status, envOverride),
  };
}

export function isAllowedTransition(
  fromStatus: OrderStatus,
  toStatus: OrderStatus,
): boolean {
  return ALLOWED_TRANSITIONS[fromStatus].includes(toStatus);
}

export function assertValidTransition(
  fromStatus: OrderStatus,
  toStatus: OrderStatus,
): void {
  if (!isAllowedTransition(fromStatus, toStatus)) {
    throw new InvalidTransitionError(fromStatus, toStatus);
  }
}

export function verifyCronSecret(
  headers: Headers | Record<string, string | undefined>,
  expectedSecret: string,
): boolean {
  if (!expectedSecret) return false;
  const auth = readHeader(headers, 'authorization') ?? '';
  const bearer = auth.toLowerCase().startsWith('bearer ')
    ? auth.slice(7).trim()
    : '';
  const headerSecret = readHeader(headers, 'x-cron-secret')?.trim() ?? '';
  const candidate = bearer || headerSecret;
  if (!candidate) return false;

  // Hash to fixed 32-byte digests so timingSafeEqual does not leak secret length.
  const expectedDigest = crypto.createHash('sha256').update(expectedSecret).digest();
  const candidateDigest = crypto.createHash('sha256').update(candidate).digest();
  return crypto.timingSafeEqual(expectedDigest, candidateDigest);
}

async function persistNotificationLog(
  sql: postgres.Sql,
  entry: NotificationLogEntry,
): Promise<string | null> {
  const rows = await sql<{ id: string }[]>`
    INSERT INTO public.notification_logs (
      order_id,
      channel,
      driver,
      recipient,
      template_key,
      message_body,
      status,
      metadata
    ) VALUES (
      ${entry.orderId ?? null},
      ${entry.channel},
      ${entry.driver},
      ${entry.recipient},
      ${entry.templateKey},
      ${entry.messageBody},
      ${entry.status},
      ${JSON.stringify(entry.metadata ?? {})}::jsonb
    )
    RETURNING id
  `;
  return rows[0]?.id ?? null;
}

function resolveWhatsappAdapter(
  sql: postgres.Sql,
  deps?: OrderStateDeps,
): WhatsappAdapter {
  if (deps?.whatsappAdapter) {
    return deps.whatsappAdapter;
  }
  return getWhatsappAdapter({
    env: deps?.env,
    persistLog: (entry) => persistNotificationLog(sql, entry),
  });
}

function buildStatusNotification(
  order: OrderDetail,
  toStatus: OrderStatus,
): {
  templateKey:
    | 'order_paid'
    | 'order_ready_pickup'
    | 'order_shipped'
    | 'order_cancelled';
  message: string;
} | null {
  switch (toStatus) {
    case 'Baru':
      if (order.paymentStatus !== 'paid') return null;
      return {
        templateKey: 'order_paid',
        message: formatOrderWhatsappMessage('order_paid', {
          orderId: order.id,
          customerName: order.customerName,
        }),
      };
    case 'Siap Diambil':
      return {
        templateKey: 'order_ready_pickup',
        message: formatOrderWhatsappMessage('order_ready_pickup', {
          orderId: order.id,
          customerName: order.customerName,
        }),
      };
    case 'Dikirim':
      return {
        templateKey: 'order_shipped',
        message: formatOrderWhatsappMessage('order_shipped', {
          orderId: order.id,
          customerName: order.customerName,
          courierName: order.courierName,
          trackingNumber: order.trackingNumber,
        }),
      };
    case 'Dibatalkan':
      return {
        templateKey: 'order_cancelled',
        message: formatOrderWhatsappMessage('order_cancelled', {
          orderId: order.id,
          customerName: order.customerName,
          cancelReason: order.cancelReason,
        }),
      };
    default:
      return null;
  }
}

async function dispatchPostCommitNotification(
  sql: postgres.Sql,
  order: OrderDetail,
  fromStatus: OrderStatus,
  toStatus: OrderStatus,
  deps?: OrderStateDeps,
): Promise<void> {
  const notif = buildStatusNotification(order, toStatus);
  if (!notif) return;

  try {
    const adapter = resolveWhatsappAdapter(sql, deps);
    await adapter.send({
      to: order.customerWa,
      orderId: order.id,
      templateKey: notif.templateKey,
      message: notif.message,
      metadata: {
        fromStatus,
        toStatus,
      },
    });
  } catch (err) {
    // Never fail an already-committed DB transition when outbound notification errors.
    console.error('Post-commit WhatsApp notification failed', {
      orderId: order.id,
      templateKey: notif.templateKey,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

async function fetchOrderRelations(
  runner: postgres.Sql,
  orderId: string,
): Promise<{ items: OrderItemDetail[]; statusLogs: OrderStatusLogDto[] }> {
  const [itemRows, logRows] = await Promise.all([
    runner<OrderItemRow[]>`
      SELECT
        id, product_id, variant_id, product_name_snapshot,
        size_grams_snapshot, grind_profile, qty, unit_price, line_total
      FROM public.order_items
      WHERE order_id = ${orderId}
    `,
    runner<OrderStatusLogRow[]>`
      SELECT id, from_status, to_status, note, created_at
      FROM public.order_status_logs
      WHERE order_id = ${orderId}
      ORDER BY created_at ASC, id ASC
    `,
  ]);

  return {
    items: itemRows.map(mapOrderItemRow),
    statusLogs: logRows.map(mapStatusLogRow),
  };
}

async function restockOrderItemsTx(
  tx: postgres.TransactionSql,
  orderId: string,
  reason: Extract<
    StockAdjustReason,
    'order_cancel_restock' | 'order_expired_restock'
  >,
  actorId: string | null,
  note: string,
): Promise<void> {
  const itemRows = await tx<{ variant_id: string; qty: number }[]>`
    SELECT variant_id, qty
    FROM public.order_items
    WHERE order_id = ${orderId}
  `;

  // Aggregate multi-grind lines sharing one variant_id and lock in ascending ID order.
  const qtyByVariant = new Map<string, number>();
  for (const item of itemRows) {
    qtyByVariant.set(
      item.variant_id,
      (qtyByVariant.get(item.variant_id) ?? 0) + Number(item.qty),
    );
  }
  const sortedVariantIds = Array.from(qtyByVariant.keys()).sort();
  if (sortedVariantIds.length === 0) {
    return;
  }

  await tx<{ id: string; stock: number }[]>`
    SELECT id, stock
    FROM public.product_variants
    WHERE id = ANY(${tx.array(sortedVariantIds)}::uuid[])
    ORDER BY id ASC
    FOR UPDATE
  `;

  const balancesAfter = new Map<string, number>();
  for (const variantId of sortedVariantIds) {
    const restockQty = qtyByVariant.get(variantId)!;
    const updatedRows = await tx<{ id: string; stock: number }[]>`
      UPDATE public.product_variants
      SET stock = stock + ${restockQty}
      WHERE id = ${variantId}::uuid
      RETURNING id, stock
    `;
    if (!updatedRows[0]) {
      throw new OrderStateError(
        409,
        `Varian produk ${variantId} tidak ditemukan saat restock.`,
      );
    }
    balancesAfter.set(variantId, Number(updatedRows[0].stock));
  }

  await tx`
    INSERT INTO public.stock_movements (
      variant_id, order_id, delta, balance_after, reason, note, actor_id
    )
    SELECT
      mv.variant_id,
      ${orderId},
      mv.delta,
      mv.balance_after,
      ${reason},
      ${note},
      ${actorId}
    FROM unnest(
      ${tx.array(sortedVariantIds)}::uuid[],
      ${tx.array(sortedVariantIds.map((id) => qtyByVariant.get(id)!))}::int[],
      ${tx.array(sortedVariantIds.map((id) => balancesAfter.get(id) ?? 0))}::int[]
    ) AS mv(variant_id, delta, balance_after)
  `;
}

async function applyOrderTransitionTx(
  tx: postgres.TransactionSql,
  order: OrderRow,
  params: {
    toStatus: OrderStatus;
    actorId: string | null;
    courierName?: string | null;
    trackingNumber?: string | null;
    cancelReason?: string | null;
    note: string;
    paymentStatus?: PaymentStatus;
  },
  envOverride?: ServerEnv,
): Promise<OrderDetail> {
  assertValidTransition(order.status, params.toStatus);

  const courierName = params.courierName?.trim() || null;
  const trackingNumber = params.trackingNumber?.trim() || null;
  const cancelReason = params.cancelReason?.trim() || null;

  if (params.toStatus === 'Dikirim' && (!courierName || !trackingNumber)) {
    throw new OrderStateError(
      400,
      'Nama kurir dan nomor resi wajib diisi untuk status Dikirim.',
    );
  }
  if (params.toStatus === 'Dibatalkan' && !cancelReason) {
    throw new OrderStateError(400, 'Alasan pembatalan wajib diisi.');
  }

  if (
    (params.toStatus === 'Dibatalkan' || params.toStatus === 'Kedaluwarsa') &&
    STOCK_HOLDING_STATUSES.has(order.status)
  ) {
    const restockReason =
      params.toStatus === 'Dibatalkan'
        ? 'order_cancel_restock'
        : 'order_expired_restock';
    const restockNote =
      params.toStatus === 'Dibatalkan'
        ? `Restock pembatalan pesanan ${order.id}`
        : `Restock kedaluwarsa pesanan ${order.id}`;
    await restockOrderItemsTx(
      tx,
      order.id,
      restockReason,
      params.actorId,
      restockNote,
    );
  }

  const nextPaymentStatus: PaymentStatus =
    params.paymentStatus ??
    (params.toStatus === 'Baru'
      ? 'paid'
      : params.toStatus === 'Kedaluwarsa' && order.payment_status === 'unpaid'
        ? 'expired'
        : order.payment_status);
  const markPaidAt = nextPaymentStatus === 'paid' && !order.paid_at;

  const updatedOrders = await tx<OrderRow[]>`
    UPDATE public.orders
    SET status = ${params.toStatus},
        payment_status = ${nextPaymentStatus},
        paid_at = CASE WHEN ${markPaidAt}::boolean THEN COALESCE(paid_at, now()) ELSE paid_at END,
        courier_name = COALESCE(${courierName}::text, courier_name),
        tracking_number = COALESCE(${trackingNumber}::text, tracking_number),
        cancel_reason = COALESCE(${cancelReason}::text, cancel_reason)
    WHERE id = ${order.id}
    RETURNING
      id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
      shipping_area_code, courier_name, tracking_number, is_member_pricing,
      subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
      payment_provider, payment_ref, payment_url, expires_at, paid_at, note,
      cancel_reason, created_at, updated_at
  `;

  await tx`
    INSERT INTO public.order_status_logs (
      order_id, from_status, to_status, actor_id, note
    ) VALUES (
      ${order.id},
      ${order.status},
      ${params.toStatus},
      ${params.actorId},
      ${params.note}
    )
  `;

  const { items, statusLogs } = await fetchOrderRelations(
    tx as unknown as postgres.Sql,
    order.id,
  );
  return mapOrderDetail(
    updatedOrders[0] ?? order,
    items,
    statusLogs,
    envOverride,
  );
}

export async function transitionOrderStatus(
  input: TransitionOrderInput,
  deps?: OrderStateDeps,
): Promise<OrderDetail> {
  const sql = deps?.sql ?? getSql();

  const txResult = await sql.begin(async (tx) => {
    const rows = await tx<OrderRow[]>`
      SELECT
        id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
        shipping_area_code, courier_name, tracking_number, is_member_pricing,
        subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
        payment_provider, payment_ref, payment_url, expires_at, paid_at, note,
        cancel_reason, created_at, updated_at
      FROM public.orders
      WHERE id = ${input.orderId}
      FOR UPDATE
    `;
    const order = rows[0];
    if (!order) {
      throw new OrderStateError(404, 'Pesanan tidak ditemukan.');
    }

    const detail = await applyOrderTransitionTx(
      tx,
      order,
      {
        toStatus: input.toStatus,
        actorId: input.actorId ?? null,
        courierName: input.courierName,
        trackingNumber: input.trackingNumber,
        cancelReason: input.cancelReason,
        note: input.note?.trim() || `Status diubah menjadi ${input.toStatus}`,
        paymentStatus: input.paymentStatus,
      },
      deps?.env,
    );

    return {
      fromStatus: order.status,
      detail,
    };
  });

  await dispatchPostCommitNotification(
    sql,
    txResult.detail,
    txResult.fromStatus,
    input.toStatus,
    deps,
  );

  return txResult.detail;
}

export async function lookupOrderByToken(
  input: { orderId: string; token: string },
  deps?: OrderStateDeps & { remoteIp?: string; skipRateLimit?: boolean },
): Promise<OrderDetail> {
  const parsed = orderLookupInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new OrderStateError(
      400,
      parsed.error.issues[0]?.message ?? 'Data pencarian pesanan tidak valid.',
    );
  }

  if (!deps?.skipRateLimit) {
    const limiter = deps?.rateLimiter ?? getRateLimiter();
    const rl = await limiter.check({
      key: `order-lookup:${deps?.remoteIp ?? 'unknown'}`,
      limit: 30,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      throw new OrderStateError(
        429,
        'Terlalu banyak permintaan. Silakan coba lagi sebentar.',
        { retryAfterSeconds: rl.retryAfterSeconds },
      );
    }
  }

  const sql = deps?.sql ?? getSql();
  const rows = await sql<OrderRow[]>`
    SELECT
      id, user_id, token_hash, customer_name, customer_wa, shipping_method,
      shipping_address, shipping_area_code, courier_name, tracking_number,
      is_member_pricing, subtotal, shipping_cost, discount_total, grand_total,
      status, payment_status, payment_provider, payment_ref, payment_url,
      expires_at, paid_at, note, cancel_reason, created_at, updated_at
    FROM public.orders
    WHERE id = ${parsed.data.orderId}
    LIMIT 1
  `;

  const row = rows[0];
  const candidateHash = hashAccessToken(parsed.data.token);
  if (!row || !row.token_hash || !timingSafeEqualHex(row.token_hash, candidateHash)) {
    throw new OrderStateError(404, 'Pesanan tidak ditemukan atau token tidak valid.');
  }

  const { items, statusLogs } = await fetchOrderRelations(sql, row.id);
  return mapOrderDetail(row, items, statusLogs, deps?.env);
}

export async function processPaymentWebhook(
  payload: unknown,
  deps?: OrderStateDeps & {
    headers?: Headers | Record<string, string | undefined>;
  },
): Promise<ProcessPaymentWebhookResult> {
  const paymentAdapter = deps?.paymentAdapter ?? getPaymentAdapter(deps?.env);

  let verified;
  try {
    verified = paymentAdapter.verifyWebhook(payload, deps?.headers);
  } catch (err) {
    if (err instanceof PaymentSignatureError) {
      throw new OrderStateError(401, err.message);
    }
    throw err;
  }

  const sql = deps?.sql ?? getSql();

  const txOutcome = await sql.begin(async (tx) => {
    const orderRows = await tx<OrderRow[]>`
      SELECT
        id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
        shipping_area_code, courier_name, tracking_number, is_member_pricing,
        subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
        payment_provider, payment_ref, payment_url, expires_at, paid_at, note,
        cancel_reason, created_at, updated_at
      FROM public.orders
      WHERE id = ${verified.orderId}
      FOR UPDATE
    `;
    const order = orderRows[0];
    if (!order) {
      throw new OrderStateError(404, 'Pesanan tidak ditemukan.');
    }

    if (
      verified.outcome === 'paid' &&
      typeof verified.grossAmount === 'number' &&
      (!Number.isFinite(verified.grossAmount) ||
        Math.round(verified.grossAmount) !== Number(order.grand_total))
    ) {
      throw new OrderStateError(
        400,
        'Nominal pembayaran webhook tidak sesuai dengan total pesanan.',
      );
    }

    const insertedEvents = await tx<{ event_id: string }[]>`
      INSERT INTO public.payment_webhook_events (
        event_id, order_id, provider, event_type, payload
      ) VALUES (
        ${verified.eventId},
        ${verified.orderId},
        ${verified.provider},
        ${verified.eventType},
        ${JSON.stringify(verified.rawPayload)}::jsonb
      )
      ON CONFLICT (event_id) DO NOTHING
      RETURNING event_id
    `;

    if (insertedEvents.length === 0) {
      const { items, statusLogs } = await fetchOrderRelations(
        tx as unknown as postgres.Sql,
        order.id,
      );
      return {
        duplicate: true,
        updated: false,
        fromStatus: order.status,
        toStatus: order.status,
        detail: mapOrderDetail(order, items, statusLogs, deps?.env),
      };
    }

    if (verified.outcome === 'paid' && order.status === 'Menunggu Pembayaran') {
      const detail = await applyOrderTransitionTx(
        tx,
        order,
        {
          toStatus: 'Baru',
          actorId: null,
          paymentStatus: 'paid',
          note: `Pembayaran diterima via ${verified.provider}`,
        },
        deps?.env,
      );
      return {
        duplicate: false,
        updated: true,
        fromStatus: order.status,
        toStatus: 'Baru' as OrderStatus,
        detail,
      };
    }

    if (
      (verified.outcome === 'expired' || verified.outcome === 'failed') &&
      order.status === 'Menunggu Pembayaran'
    ) {
      const detail = await applyOrderTransitionTx(
        tx,
        order,
        {
          toStatus: 'Kedaluwarsa',
          actorId: null,
          paymentStatus: 'expired',
          note: `Pembayaran ${verified.outcome} via ${verified.provider}`,
        },
        deps?.env,
      );
      return {
        duplicate: false,
        updated: true,
        fromStatus: order.status,
        toStatus: 'Kedaluwarsa' as OrderStatus,
        detail,
      };
    }

    const { items, statusLogs } = await fetchOrderRelations(
      tx as unknown as postgres.Sql,
      order.id,
    );
    return {
      duplicate: false,
      updated: false,
      fromStatus: order.status,
      toStatus: order.status,
      detail: mapOrderDetail(order, items, statusLogs, deps?.env),
    };
  });

  if (txOutcome.updated && !txOutcome.duplicate) {
    await dispatchPostCommitNotification(
      sql,
      txOutcome.detail,
      txOutcome.fromStatus,
      txOutcome.toStatus,
      deps,
    );
  }

  return {
    duplicate: txOutcome.duplicate,
    updated: txOutcome.updated,
    eventId: verified.eventId,
    order: txOutcome.detail,
  };
}

async function verifyActorOwnsOrAdmin(
  sql: postgres.Sql,
  order: Pick<OrderRow, 'user_id'>,
  actor: AuthActor | null,
): Promise<boolean> {
  if (!actor?.userId || !actor.emailConfirmed) {
    return false;
  }
  if (order.user_id && order.user_id === actor.userId) {
    return true;
  }
  const profiles = await sql<{ role: string }[]>`
    SELECT role
    FROM public.user_profiles
    WHERE id = ${actor.userId}::uuid
    LIMIT 1
  `;
  const role = profiles[0]?.role;
  return role === 'admin' || role === 'owner';
}

async function authorizeSimulatorCaller(
  sql: postgres.Sql,
  order: OrderRow,
  token: string | undefined,
  actor: AuthActor | null,
): Promise<boolean> {
  if (token && order.token_hash) {
    if (timingSafeEqualHex(order.token_hash, hashAccessToken(token))) {
      return true;
    }
  }

  return verifyActorOwnsOrAdmin(sql, order, actor);
}

export async function getOrderForViewer(
  input: {
    orderId: string;
    token?: string | null;
    actor: AuthActor | null;
  },
  deps?: OrderStateDeps,
): Promise<OrderDetail | null> {
  const orderId = input.orderId.trim();
  const token = input.token?.trim() ?? '';
  if (!orderId || orderId.length > 64) {
    return null;
  }

  const sql = deps?.sql ?? getSql();
  const rows = await sql<OrderRow[]>`
    SELECT
      id, user_id, token_hash, customer_name, customer_wa, shipping_method,
      shipping_address, shipping_area_code, courier_name, tracking_number,
      is_member_pricing, subtotal, shipping_cost, discount_total, grand_total,
      status, payment_status, payment_provider, payment_ref, payment_url,
      expires_at, paid_at, note, cancel_reason, created_at, updated_at
    FROM public.orders
    WHERE id = ${orderId}
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) {
    return null;
  }

  const authorized = token
    ? Boolean(
        row.token_hash &&
          timingSafeEqualHex(row.token_hash, hashAccessToken(token)),
      )
    : await verifyActorOwnsOrAdmin(sql, row, input.actor);

  if (!authorized) {
    return null;
  }

  const { items, statusLogs } = await fetchOrderRelations(sql, row.id);
  return mapOrderDetail(row, items, statusLogs, deps?.env);
}

export async function simulatePaymentAction(
  input: SimulatePaymentInput,
  actor: AuthActor | null,
  deps?: OrderStateDeps & { remoteIp?: string; skipRateLimit?: boolean },
): Promise<SimulatePaymentResult> {
  const env = deps?.env ?? getServerEnv();
  if (env.APP_ENV === 'production' || env.PAYMENT_DRIVER !== 'simulator') {
    throw new OrderStateError(404, 'Not found');
  }

  const parsed = simulatePaymentInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new OrderStateError(
      400,
      parsed.error.issues[0]?.message ?? 'Input simulasi tidak valid.',
    );
  }
  const data = parsed.data;

  if (!deps?.skipRateLimit) {
    const limiter = deps?.rateLimiter ?? getRateLimiter();
    const rl = await limiter.check({
      key: `sim-pay:${deps?.remoteIp ?? 'unknown'}`,
      limit: 30,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      throw new OrderStateError(
        429,
        'Terlalu banyak permintaan. Silakan coba lagi sebentar.',
        { retryAfterSeconds: rl.retryAfterSeconds },
      );
    }
  }

  const sql = deps?.sql ?? getSql();
  const rows = await sql<OrderRow[]>`
    SELECT
      id, user_id, token_hash, customer_name, customer_wa, shipping_method,
      shipping_address, shipping_area_code, courier_name, tracking_number,
      is_member_pricing, subtotal, shipping_cost, discount_total, grand_total,
      status, payment_status, payment_provider, payment_ref, payment_url,
      expires_at, paid_at, note, cancel_reason, created_at, updated_at
    FROM public.orders
    WHERE id = ${data.orderId}
    LIMIT 1
  `;

  const order = rows[0];
  if (!order) {
    throw new OrderStateError(404, 'Pesanan tidak ditemukan.');
  }

  const authorized = await authorizeSimulatorCaller(sql, order, data.token, actor);
  if (!authorized) {
    throw new OrderStateError(403, 'Akses simulasi pembayaran ditolak.');
  }

  const targetStatus: OrderStatus =
    data.action === 'paid'
      ? 'Baru'
      : data.action === 'expired'
        ? 'Kedaluwarsa'
        : 'Dibatalkan';
  if (order.status !== 'Menunggu Pembayaran') {
    throw new InvalidTransitionError(order.status, targetStatus);
  }

  if (data.action === 'cancel') {
    const cancelled = await transitionOrderStatus(
      {
        orderId: order.id,
        toStatus: 'Dibatalkan',
        actorId: actor?.userId ?? null,
        cancelReason:
          data.cancelReason?.trim() || 'Dibatalkan melalui simulator pembayaran',
        note: 'Dibatalkan melalui simulator pembayaran',
      },
      { sql, whatsappAdapter: deps?.whatsappAdapter, env },
    );
    return { action: 'cancel', order: cancelled };
  }

  if (env.CRON_SECRET && (deps?.paymentAdapter?.driver ?? env.PAYMENT_DRIVER) === 'simulator') {
    const simPayload: SimulatorWebhookPayload = {
      eventId: `sim-${data.action}-${order.id}-${crypto.randomUUID()}`,
      orderId: order.id,
      status: data.action,
      amount: Number(order.grand_total),
    };
    const signature = signSimulatorWebhook(simPayload, env.CRON_SECRET);
    const webhookRes = await processPaymentWebhook(
      { ...simPayload, signature },
      {
        sql,
        paymentAdapter: deps?.paymentAdapter,
        whatsappAdapter: deps?.whatsappAdapter,
        env,
      },
    );
    return { action: data.action, order: webhookRes.order };
  }

  const updated = await transitionOrderStatus(
    {
      orderId: order.id,
      toStatus: targetStatus,
      actorId: actor?.userId ?? null,
      paymentStatus: data.action === 'paid' ? 'paid' : 'expired',
      note:
        data.action === 'paid'
          ? 'Pembayaran disimulasikan berhasil'
          : 'Pembayaran disimulasikan kedaluwarsa',
    },
    { sql, whatsappAdapter: deps?.whatsappAdapter, env },
  );
  return { action: data.action, order: updated };
}

export async function expireTimedOutOrders(
  deps?: OrderStateDeps & { limit?: number },
): Promise<ExpireOrdersResult> {
  const sql = deps?.sql ?? getSql();
  const nowIso = (deps?.now ?? (() => new Date()))().toISOString();
  const batchLimit = Math.max(1, Math.min(500, deps?.limit ?? 100));

  const expiredOrderIds = await sql.begin(async (tx) => {
    // FOR UPDATE SKIP LOCKED ensures concurrent cron/webhook workers never double-restock an order.
    const candidates = await tx<OrderRow[]>`
      SELECT
        id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
        shipping_area_code, courier_name, tracking_number, is_member_pricing,
        subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
        payment_provider, payment_ref, payment_url, expires_at, paid_at, note,
        cancel_reason, created_at, updated_at
      FROM public.orders
      WHERE status = 'Menunggu Pembayaran'
        AND expires_at IS NOT NULL
        AND expires_at <= ${nowIso}::timestamptz
      ORDER BY id ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${batchLimit}
    `;

    const processedIds: string[] = [];
    for (const order of candidates) {
      await applyOrderTransitionTx(
        tx,
        order,
        {
          toStatus: 'Kedaluwarsa',
          actorId: null,
          paymentStatus: 'expired',
          note: 'Batas waktu pembayaran habis (auto-expire)',
        },
        deps?.env,
      );
      processedIds.push(order.id);
    }

    return processedIds;
  });

  return {
    expiredCount: expiredOrderIds.length,
    expiredOrderIds,
  };
}
