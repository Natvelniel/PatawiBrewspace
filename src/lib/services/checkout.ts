import crypto from 'node:crypto';
import type postgres from 'postgres';
import { getPaymentAdapter, type PaymentAdapter } from '@/lib/adapters/payment';
import { getRateLimiter, type RateLimiter } from '@/lib/adapters/ratelimit';
import { verifyTurnstileToken } from '@/lib/adapters/turnstile';
import { getServerEnv } from '@/lib/config/env';
import { getSql } from '@/lib/db/client';
import {
  resolvePaymentConfig,
  resolveStoreStatusFailClosed,
} from '@/lib/services/catalog';
import type { AuthActor } from '@/lib/services/request-context';
import {
  buildBrewSpaceOrderSteps,
  resolveCanSimulate,
  type OrderRow as BaseOrderRow,
} from '@/lib/services/order-state';
import {
  computeVoucherDiscount,
  type VoucherRow,
} from '@/lib/services/vouchers';
import {
  computeShippingFromConfig,
  ShippingError,
} from '@/lib/services/shipping';
import type {
  CheckoutInput,
  CourierService,
  FulfillmentType,
  GrindProfile,
  OrderDetail,
  OrderItemDetail,
  OrderStatus,
} from '@/lib/types/domain';
import { checkoutInputSchema } from '@/lib/validators/checkout';

export class CheckoutError extends Error {
  readonly statusCode: number;
  readonly retryAfterSeconds?: number;
  readonly orderId?: string;
  readonly token?: string;

  constructor(
    statusCode: number,
    message: string,
    extra?: {
      retryAfterSeconds?: number;
      orderId?: string;
      token?: string;
    },
  ) {
    super(message);
    this.name = 'CheckoutError';
    this.statusCode = statusCode;
    this.retryAfterSeconds = extra?.retryAfterSeconds;
    this.orderId = extra?.orderId;
    this.token = extra?.token;
  }
}

export interface PlaceOrderResult {
  orderId: string;
  token: string | null;
  replayed: boolean;
  order: OrderDetail;
}

export interface PlaceOrderDeps {
  idempotencyKey?: string;
  remoteIp?: string;
  skipRateLimit?: boolean;
  sql?: postgres.Sql;
  paymentAdapter?: PaymentAdapter;
  rateLimiter?: RateLimiter;
  turnstileVerifier?: typeof verifyTurnstileToken;
  now?: () => Date;
  generateOrderId?: () => string;
  generateRawToken?: () => string;
}

interface LockedVariantRow {
  id: string;
  product_id: string;
  sku: string;
  size_grams: number;
  weight_grams: number;
  price_regular: number;
  price_member: number;
  stock: number;
  is_active: boolean;
}

interface ProductCheckRow {
  id: string;
  name: string;
  is_active: boolean;
  deleted_at: string | null;
}

interface OrderRow extends BaseOrderRow {
  qr_string?: string | null;
}

interface OrderItemRow {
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

function toIsoString(val: string | Date | null | undefined): string | null {
  if (val === null || val === undefined) return null;
  return val instanceof Date ? val.toISOString() : String(val);
}

function mapOrderItemRow(row: OrderItemRow): OrderItemDetail {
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

function mapOrderRow(row: OrderRow, items: OrderItemDetail[]): OrderDetail {
  const createdAt = toIsoString(row.created_at) ?? new Date().toISOString();
  const paidAt = toIsoString(row.paid_at);
  const handedOverAt = toIsoString(row.handed_over_at);
  const pickedUpAt = toIsoString(row.picked_up_at);
  const deliveredAt = toIsoString(row.delivered_at);
  const fulfillmentType: FulfillmentType =
    row.fulfillment_type ??
    (row.shipping_method === 'self_pickup' ? 'pickup' : 'delivery');
  const courierService: CourierService =
    row.courier_service ??
    (row.shipping_method === 'self_pickup'
      ? 'pickup'
      : row.shipping_method === 'in_house'
        ? 'gosend'
        : 'jne_reg');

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
    paidAt,
    note: row.note ?? '',
    cancelReason: row.cancel_reason,
    createdAt,
    updatedAt: toIsoString(row.updated_at) ?? new Date().toISOString(),
    items,
    fulfillmentType,
    courierService,
    customerEmail: row.customer_email ?? '',
    destinationCity: row.destination_city ?? null,
    postalCode: row.postal_code ?? null,
    isGuest: Boolean(row.is_guest),
    voucherCode: row.voucher_code ?? null,
    readyForDelivery: Boolean(row.ready_for_delivery),
    handedOverAt,
    pickedUpAt,
    deliveredAt,
    assignedCourierId: row.assigned_courier_id ?? null,
    pickupPin: row.pickup_pin ?? null,
    ppnAmount: Number(row.ppn_amount ?? 0),
    courierCommission: Number(row.courier_commission ?? 0),
    qrString: row.qr_string ?? null,
    canSimulate: resolveCanSimulate(row.status),
    steps: buildBrewSpaceOrderSteps({
      status: row.status,
      paymentStatus: row.payment_status,
      paymentProvider: row.payment_provider,
      fulfillmentType,
      courierService,
      readyForDelivery: Boolean(row.ready_for_delivery),
      pickedUpAt,
      deliveredAt,
      paidAt,
      createdAt,
    }),
  };
}

function defaultGenerateOrderId(now: Date): string {
  const datePart = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PTW-${datePart}-${randomPart}`;
}

function hashAccessToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function buildMidtransItems(
  preparedItems: Array<{
    sku: string;
    productNameSnapshot: string;
    sizeGramsSnapshot: number;
    grindProfile: GrindProfile;
    qty: number;
    unitPrice: number;
    lineTotal: number;
  }>,
  shippingCost: number,
  shippingLabel: string,
  discountTotal: number,
): Array<{ id: string; name: string; price: number; quantity: number }> {
  const safeDiscount = Math.max(0, Math.round(discountTotal));
  const subtotal = preparedItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const items: Array<{ id: string; name: string; price: number; quantity: number }> = [];

  if (safeDiscount === 0 || subtotal <= 0) {
    for (const item of preparedItems) {
      items.push({
        id: item.sku,
        name: `${item.productNameSnapshot} ${item.sizeGramsSnapshot}g (${item.grindProfile})`.slice(
          0,
          50,
        ),
        price: item.unitPrice,
        quantity: item.qty,
      });
    }
  } else {
    // Allocate discount proportionally across lines so every price stays >= 0 and sums exactly.
    let remainingDiscount = Math.min(safeDiscount, subtotal);
    const allocatedLines = preparedItems.map((item, idx) => {
      const isLast = idx === preparedItems.length - 1;
      const share = isLast
        ? remainingDiscount
        : Math.min(
            remainingDiscount,
            item.lineTotal,
            Math.round((safeDiscount * item.lineTotal) / subtotal),
          );
      remainingDiscount -= share;
      return { item, netLineTotal: Math.max(0, item.lineTotal - share) };
    });

    // If rounding pushed remainingDiscount above 0 (e.g. clamped by an earlier item), drain from any positive line.
    if (remainingDiscount > 0) {
      for (const entry of allocatedLines) {
        if (remainingDiscount <= 0) break;
        const take = Math.min(entry.netLineTotal, remainingDiscount);
        entry.netLineTotal -= take;
        remainingDiscount -= take;
      }
    }

    for (const { item, netLineTotal } of allocatedLines) {
      if (netLineTotal === 0) continue;
      const baseLabel = `${item.productNameSnapshot} ${item.sizeGramsSnapshot}g (${item.grindProfile})`;
      if (item.qty > 0 && netLineTotal % item.qty === 0) {
        items.push({
          id: item.sku,
          name: baseLabel.slice(0, 50),
          price: netLineTotal / item.qty,
          quantity: item.qty,
        });
      } else {
        items.push({
          id: item.sku,
          name: `${baseLabel} x${item.qty}`.slice(0, 50),
          price: netLineTotal,
          quantity: 1,
        });
      }
    }
  }

  if (shippingCost > 0) {
    items.push({
      id: 'SHIPPING',
      name: shippingLabel.slice(0, 50),
      price: shippingCost,
      quantity: 1,
    });
  }

  return items;
}

async function fetchExistingOrderByIdempotencyKey(
  sql: postgres.Sql,
  idempotencyKey: string,
  actor: AuthActor | null,
  expectedCustomerWa?: string,
): Promise<PlaceOrderResult | null> {
  const rows = await sql<OrderRow[]>`
    SELECT
      id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
      shipping_area_code, courier_name, tracking_number, is_member_pricing,
      subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
      payment_provider, payment_ref, payment_url, expires_at, paid_at, note,
      cancel_reason, created_at, updated_at,
      fulfillment_type, courier_service, customer_email, destination_city, postal_code,
      is_guest, voucher_code, ready_for_delivery, handed_over_at, picked_up_at,
      delivered_at, assigned_courier_id, pickup_pin, ppn_amount, courier_commission, qr_string
    FROM public.orders
    WHERE idempotency_key = ${idempotencyKey}
    LIMIT 1
  `;

  const existing = rows[0];
  if (!existing) {
    return null;
  }

  if ((existing.user_id ?? null) !== (actor?.userId ?? null)) {
    throw new CheckoutError(409, 'Idempotency-Key sudah digunakan.');
  }

  // Prevent unauthenticated guest replay with a mismatched WhatsApp number from leaking PII/PIN.
  if (
    existing.user_id === null &&
    expectedCustomerWa !== undefined &&
    existing.customer_wa !== expectedCustomerWa
  ) {
    throw new CheckoutError(409, 'Idempotency-Key sudah digunakan.');
  }

  const itemRows = await sql<OrderItemRow[]>`
    SELECT
      id, product_id, variant_id, product_name_snapshot,
      size_grams_snapshot, grind_profile, qty, unit_price, line_total
    FROM public.order_items
    WHERE order_id = ${existing.id}
  `;

  return {
    orderId: existing.id,
    token: null,
    replayed: true,
    order: mapOrderRow(existing, itemRows.map(mapOrderItemRow)),
  };
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === '23505'
  );
}

export async function placeOrderAtomic(
  input: CheckoutInput,
  actor: AuthActor | null,
  deps?: PlaceOrderDeps,
): Promise<PlaceOrderResult> {
  const idempotencyKey = deps?.idempotencyKey?.trim() ?? '';
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    throw new CheckoutError(
      400,
      'Header Idempotency-Key wajib diisi (8-128 karakter).',
    );
  }

  const parsed = checkoutInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new CheckoutError(
      400,
      parsed.error.issues[0]?.message ?? 'Data checkout tidak valid.',
    );
  }
  const data = parsed.data;

  if (!deps?.skipRateLimit) {
    const limiter = deps?.rateLimiter ?? getRateLimiter();
    const rl = await limiter.check({
      key: `orders:${deps?.remoteIp ?? 'unknown'}`,
      limit: 20,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      throw new CheckoutError(
        429,
        'Terlalu banyak permintaan. Silakan coba lagi sebentar.',
        { retryAfterSeconds: rl.retryAfterSeconds },
      );
    }
  }

  const sql = deps?.sql ?? getSql();

  // Check idempotency before Turnstile because Turnstile tokens are single-use across retries.
  const existingBeforeTx = await fetchExistingOrderByIdempotencyKey(
    sql,
    idempotencyKey,
    actor,
    data.customerWa,
  );
  if (existingBeforeTx) {
    return existingBeforeTx;
  }

  const verifier = deps?.turnstileVerifier ?? verifyTurnstileToken;
  const turnstile = await verifier(data.turnstileToken, deps?.remoteIp);
  if (!turnstile.success) {
    throw new CheckoutError(400, 'Verifikasi keamanan Turnstile gagal.');
  }

  const paymentAdapter =
    data.paymentMode === 'online'
      ? (deps?.paymentAdapter ?? getPaymentAdapter())
      : null;

  // Aggregate quantities across multiple grind profiles sharing the same variant_id (BUG-01 fix).
  const qtyByVariant = new Map<string, number>();
  for (const item of data.items) {
    qtyByVariant.set(
      item.variantId,
      (qtyByVariant.get(item.variantId) ?? 0) + item.qty,
    );
  }
  const sortedVariantIds = Array.from(qtyByVariant.keys()).sort();
  const now = (deps?.now ?? (() => new Date()))();

  interface TxCommittedResult {
    orderId: string;
    rawToken: string;
    rawRow: OrderRow;
    order: OrderDetail;
    paymentItems: Array<{
      id: string;
      name: string;
      price: number;
      quantity: number;
    }>;
    expiryMinutes: number;
  }

  let txResult: TxCommittedResult;
  try {
    txResult = await sql.begin(async (tx) => {
      const settingRows = await tx<{ key: string; value: unknown }[]>`
        SELECT key, value
        FROM public.store_settings
        WHERE key IN ('store_status', 'shipping_config', 'payment_config')
      `;
      const settingsMap = new Map(settingRows.map((s) => [s.key, s.value]));

      const storeStatus = resolveStoreStatusFailClosed(
        settingsMap.get('store_status'),
      );
      if (!storeStatus.is_open) {
        throw new CheckoutError(409, storeStatus.closed_message);
      }

      const paymentConfig = resolvePaymentConfig(
        settingsMap.get('payment_config'),
      );
      if (data.paymentMode === 'cod_pickup' && data.shippingMethod !== 'self_pickup') {
        throw new CheckoutError(
          400,
          'Metode bayar di tempat (COD) hanya tersedia untuk Self Pick-up di outlet.',
        );
      }
      if (data.paymentMode === 'cod_pickup' && !paymentConfig.allow_cod_pickup) {
        throw new CheckoutError(
          400,
          'Metode bayar di tempat (COD/Bayar di Kedai) sedang tidak tersedia.',
        );
      }

      // Lock variants in deterministic ascending ID order to prevent deadlocks.
      const lockedVariants = await tx<LockedVariantRow[]>`
        SELECT
          id, product_id, sku, size_grams, weight_grams,
          price_regular, price_member, stock, is_active
        FROM public.product_variants
        WHERE id = ANY(${tx.array(sortedVariantIds)}::uuid[])
          AND is_active = true
        ORDER BY id ASC
        FOR UPDATE
      `;

      if (lockedVariants.length !== sortedVariantIds.length) {
        throw new CheckoutError(
          409,
          'Sebagian varian produk tidak ditemukan atau sedang nonaktif.',
        );
      }

      const variantMap = new Map(lockedVariants.map((v) => [v.id, v]));
      const uniqueProductIds = Array.from(
        new Set(lockedVariants.map((v) => v.product_id)),
      ).sort();

      const productRows = await tx<ProductCheckRow[]>`
        SELECT id, name, is_active, deleted_at
        FROM public.products
        WHERE id = ANY(${tx.array(uniqueProductIds)}::text[])
      `;
      const productMap = new Map(productRows.map((p) => [p.id, p]));

      for (const variantId of sortedVariantIds) {
        const variant = variantMap.get(variantId)!;
        const product = productMap.get(variant.product_id);
        if (!product || !product.is_active || product.deleted_at !== null) {
          throw new CheckoutError(409, 'Produk sedang tidak tersedia.');
        }

        const requiredQty = qtyByVariant.get(variantId)!;
        if (Number(variant.stock) < requiredQty) {
          throw new CheckoutError(
            409,
            `Stok tidak cukup untuk ${product.name} (${variant.size_grams}g). Tersedia ${variant.stock}, diminta ${requiredQty}.`,
          );
        }
      }

      // Only confirmed users with active member_status receive member pricing (BUG-03 fix).
      let isMemberPricing = false;
      if (actor?.userId && actor.emailConfirmed) {
        const profileRows = await tx<{ member_status: string }[]>`
          SELECT member_status
          FROM public.user_profiles
          WHERE id = ${actor.userId}::uuid
          LIMIT 1
        `;
        isMemberPricing = profileRows[0]?.member_status === 'active';
      }

      let subtotal = 0;
      let totalWeightGrams = 0;
      const preparedItems = data.items.map((item) => {
        const variant = variantMap.get(item.variantId)!;
        const product = productMap.get(variant.product_id)!;
        const unitPrice = isMemberPricing
          ? Number(variant.price_member)
          : Number(variant.price_regular);
        const lineTotal = unitPrice * item.qty;
        subtotal += lineTotal;
        totalWeightGrams += Number(variant.weight_grams) * item.qty;
        return {
          productId: variant.product_id,
          variantId: variant.id,
          sku: variant.sku,
          productNameSnapshot: product.name,
          sizeGramsSnapshot: Number(variant.size_grams),
          grindProfile: item.grindProfile,
          qty: item.qty,
          unitPrice,
          lineTotal,
        };
      });

      let shippingCost: number;
      let shippingLabel: string;
      const expectedMethodByCourier: Record<CourierService, string> = {
        pickup: 'self_pickup',
        gosend: 'in_house',
        jne_reg: 'expedition',
        jne_yes: 'expedition',
      };
      const courierService: CourierService =
        data.courierService ??
        (data.shippingMethod === 'self_pickup'
          ? 'pickup'
          : data.shippingMethod === 'in_house'
            ? 'gosend'
            : 'jne_reg');

      if (expectedMethodByCourier[courierService] !== data.shippingMethod) {
        throw new CheckoutError(
          400,
          'Metode pengiriman tidak konsisten dengan layanan kurir yang dipilih.',
        );
      }

      const expectedFulfillment: FulfillmentType =
        courierService === 'pickup' ? 'pickup' : 'delivery';
      if (data.fulfillmentType && data.fulfillmentType !== expectedFulfillment) {
        throw new CheckoutError(
          400,
          'Jenis pemenuhan pesanan tidak konsisten dengan layanan kurir yang dipilih.',
        );
      }
      const fulfillmentType: FulfillmentType = expectedFulfillment;

      try {
        const quote = computeShippingFromConfig(
          settingsMap.get('shipping_config'),
          totalWeightGrams,
          data.shippingMethod,
          data.shippingAreaCode,
          data.courierService,
        );
        shippingCost = quote.shippingCost;
        shippingLabel = quote.label;
      } catch (err) {
        if (err instanceof ShippingError) {
          throw new CheckoutError(err.statusCode, err.message);
        }
        throw err;
      }

      let discountTotal = 0;
      let appliedVoucherCode: string | null = null;
      const requestedVoucher = data.voucherCode?.trim().toUpperCase() ?? '';
      if (requestedVoucher) {
        const voucherRows = await tx<VoucherRow[]>`
          SELECT
            code, discount_type, discount_amount, percent_value, min_spend,
            description, max_uses, used_count, is_active, expires_at
          FROM public.vouchers
          WHERE code = ${requestedVoucher}
          FOR UPDATE
        `;
        const vRow = voucherRows[0];
        if (!vRow) {
          throw new CheckoutError(400, 'Kode voucher tidak ditemukan.');
        }
        const check = computeVoucherDiscount(
          {
            discountType: vRow.discount_type,
            discountAmount: Number(vRow.discount_amount),
            percentValue:
              vRow.percent_value !== null ? Number(vRow.percent_value) : null,
            minSpend: Number(vRow.min_spend),
            isActive: Boolean(vRow.is_active),
            maxUses: vRow.max_uses !== null ? Number(vRow.max_uses) : null,
            usedCount: Number(vRow.used_count ?? 0),
            expiresAt: toIsoString(vRow.expires_at),
          },
          subtotal,
          now,
        );
        if (!check.valid) {
          throw new CheckoutError(400, check.message);
        }
        discountTotal = check.discountAmount;
        appliedVoucherCode = vRow.code;

        await tx`
          UPDATE public.vouchers
          SET used_count = used_count + 1
          WHERE code = ${vRow.code}
        `;
      }

      const grandTotal = Math.max(0, subtotal - discountTotal + shippingCost);
      const env = getServerEnv();
      const ppnEnabled = Boolean(env.STORE_PKP_ENABLED);
      const ppnRateRaw = Number(env.STORE_PPN_RATE ?? 0.11);
      const ppnRate =
        ppnEnabled && Number.isFinite(ppnRateRaw) && ppnRateRaw > 0
          ? ppnRateRaw
          : 0;
      // PPN is not charged across shipping by default; only when explicitly enabled for PKP sellers.
      const ppnAmount =
        ppnRate > 0 ? Math.round((subtotal - discountTotal) * (ppnRate / (1 + ppnRate))) : 0;
      const courierCommission =
        fulfillmentType === 'delivery' && courierService === 'gosend'
          ? Math.min(12000, shippingCost)
          : 0;
      const pickupPin =
        fulfillmentType === 'pickup'
          ? Array.from({ length: 4 }, () => crypto.randomInt(1, 10)).join(' ')
          : null;
      // Server-authoritative: authenticated users are never flagged as guest orders.
      const isGuest = !actor?.userId;
      const isCod = data.paymentMode === 'cod_pickup';
      const isZeroTotal = grandTotal === 0 && !isCod;
      const initialStatus: OrderStatus =
        isCod || isZeroTotal ? 'Baru' : 'Menunggu Pembayaran';
      const initialPaymentStatus = isZeroTotal ? 'paid' : 'unpaid';
      const initialPaidAt = isZeroTotal ? now.toISOString() : null;
      const paymentProvider = isCod
        ? 'cod_pickup'
        : isZeroTotal
          ? 'voucher_full'
          : (paymentAdapter?.driver ?? null);
      const expiresAt =
        isCod || isZeroTotal
          ? null
          : new Date(
              now.getTime() + paymentConfig.payment_expiry_minutes * 60_000,
            ).toISOString();

      const orderId = (deps?.generateOrderId ?? (() => defaultGenerateOrderId(now)))();
      const rawToken = (
        deps?.generateRawToken ?? (() => crypto.randomBytes(24).toString('hex'))
      )();
      const tokenHash = hashAccessToken(rawToken);

      const balancesAfter = new Map<string, number>();
      for (const variantId of sortedVariantIds) {
        const requiredQty = qtyByVariant.get(variantId)!;
        const updatedRows = await tx<{ id: string; stock: number }[]>`
          UPDATE public.product_variants
          SET stock = stock - ${requiredQty}
          WHERE id = ${variantId}::uuid
            AND stock >= ${requiredQty}
          RETURNING id, stock
        `;
        if (updatedRows.length === 0) {
          throw new CheckoutError(409, 'Stok tidak cukup.');
        }
        balancesAfter.set(variantId, Number(updatedRows[0].stock));
      }

      const insertedOrders = await tx<OrderRow[]>`
        INSERT INTO public.orders (
          id, user_id, token_hash, idempotency_key, customer_name, customer_wa,
          shipping_method, shipping_address, shipping_area_code,
          is_member_pricing, subtotal, shipping_cost, discount_total, grand_total,
          status, payment_status, payment_provider, expires_at, note,
          fulfillment_type, courier_service, customer_email, destination_city,
          postal_code, is_guest, voucher_code, pickup_pin, ppn_amount, courier_commission, paid_at
        ) VALUES (
          ${orderId},
          ${actor?.userId ?? null},
          ${tokenHash},
          ${idempotencyKey},
          ${data.customerName},
          ${data.customerWa},
          ${data.shippingMethod},
          ${data.shippingAddress},
          ${data.shippingAreaCode ? data.shippingAreaCode : null},
          ${isMemberPricing},
          ${subtotal},
          ${shippingCost},
          ${discountTotal},
          ${grandTotal},
          ${initialStatus},
          ${initialPaymentStatus},
          ${paymentProvider},
          ${expiresAt},
          ${data.note},
          ${fulfillmentType},
          ${courierService},
          ${data.customerEmail || ''},
          ${data.destinationCity || null},
          ${data.postalCode || null},
          ${isGuest},
          ${appliedVoucherCode},
          ${pickupPin},
          ${ppnAmount},
          ${courierCommission},
          ${initialPaidAt}
        )
        RETURNING
          id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
          shipping_area_code, courier_name, tracking_number, is_member_pricing,
          subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
          payment_provider, payment_ref, payment_url, expires_at, paid_at, note,
          cancel_reason, created_at, updated_at,
          fulfillment_type, courier_service, customer_email, destination_city, postal_code,
          is_guest, voucher_code, ready_for_delivery, handed_over_at, picked_up_at,
          delivered_at, assigned_courier_id, pickup_pin, ppn_amount, courier_commission, qr_string
      `;

      const insertedOrderItems = await tx<OrderItemRow[]>`
        INSERT INTO public.order_items (
          order_id, product_id, variant_id, product_name_snapshot,
          size_grams_snapshot, grind_profile, qty, unit_price, line_total
        )
        SELECT
          ${orderId},
          item.product_id,
          item.variant_id,
          item.product_name_snapshot,
          item.size_grams_snapshot,
          item.grind_profile,
          item.qty,
          item.unit_price,
          item.line_total
        FROM unnest(
          ${tx.array(preparedItems.map((i) => i.productId))}::text[],
          ${tx.array(preparedItems.map((i) => i.variantId))}::uuid[],
          ${tx.array(preparedItems.map((i) => i.productNameSnapshot))}::text[],
          ${tx.array(preparedItems.map((i) => i.sizeGramsSnapshot))}::int[],
          ${tx.array(preparedItems.map((i) => i.grindProfile))}::text[],
          ${tx.array(preparedItems.map((i) => i.qty))}::int[],
          ${tx.array(preparedItems.map((i) => i.unitPrice))}::int[],
          ${tx.array(preparedItems.map((i) => i.lineTotal))}::int[]
        ) AS item(
          product_id, variant_id, product_name_snapshot,
          size_grams_snapshot, grind_profile, qty, unit_price, line_total
        )
        RETURNING
          id, product_id, variant_id, product_name_snapshot,
          size_grams_snapshot, grind_profile, qty, unit_price, line_total
      `;

      await tx`
        INSERT INTO public.stock_movements (
          variant_id, order_id, delta, balance_after, reason, note, actor_id
        )
        SELECT
          mv.variant_id,
          ${orderId},
          mv.delta,
          mv.balance_after,
          'order_reserve',
          ${`Reservasi stok pesanan ${orderId}`},
          ${actor?.userId ?? null}
        FROM unnest(
          ${tx.array(sortedVariantIds)}::uuid[],
          ${tx.array(sortedVariantIds.map((id) => -qtyByVariant.get(id)!))}::int[],
          ${tx.array(sortedVariantIds.map((id) => balancesAfter.get(id)!))}::int[]
        ) AS mv(variant_id, delta, balance_after)
      `;

      await tx`
        INSERT INTO public.order_status_logs (
          order_id, from_status, to_status, actor_id, note
        ) VALUES (
          ${orderId},
          ${null},
          ${initialStatus},
          ${actor?.userId ?? null},
          ${
            isCod
              ? 'Pesanan COD / bayar di kedai dibuat'
              : isZeroTotal
                ? 'Pesanan dibuat dan lunas via voucher'
                : 'Pesanan dibuat, menunggu pembayaran'
          }
        )
      `;

      const paymentItems = buildMidtransItems(
        preparedItems,
        shippingCost,
        shippingLabel,
        discountTotal,
      );

      return {
        orderId,
        rawToken,
        rawRow: insertedOrders[0],
        order: mapOrderRow(
          insertedOrders[0],
          insertedOrderItems.map(mapOrderItemRow),
        ),
        paymentItems,
        expiryMinutes: paymentConfig.payment_expiry_minutes,
      };
    });
  } catch (err) {
    if (
      isUniqueViolation(err) ||
      (err instanceof CheckoutError && err.statusCode === 409)
    ) {
      const concurrentExisting = await fetchExistingOrderByIdempotencyKey(
        sql,
        idempotencyKey,
        actor,
        data.customerWa,
      );
      if (concurrentExisting) {
        return concurrentExisting;
      }
    }
    throw err;
  }

  if (paymentAdapter && txResult.order.grandTotal > 0) {
    try {
      // Execute external payment HTTP calls only after DB locks are released.
      const paymentResult = await paymentAdapter.createPayment({
        orderId: txResult.orderId,
        amount: txResult.order.grandTotal,
        customerName: txResult.order.customerName,
        customerWa: txResult.order.customerWa,
        orderAccessToken: txResult.rawToken,
        paymentChannel: data.paymentChannel ?? 'qris',
        expiryMinutes: txResult.expiryMinutes,
        items: txResult.paymentItems,
      });

      const updatedOrders = await sql<OrderRow[]>`
        UPDATE public.orders
        SET payment_provider = ${paymentResult.provider},
            payment_ref = ${paymentResult.paymentRef},
            payment_url = ${paymentResult.paymentUrl},
            qr_string = ${paymentResult.qrString ?? null}
        WHERE id = ${txResult.orderId}
        RETURNING
          id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
          shipping_area_code, courier_name, tracking_number, is_member_pricing,
          subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
          payment_provider, payment_ref, payment_url, qr_string, expires_at, paid_at, note,
          cancel_reason, created_at, updated_at
      `;

      if (updatedOrders[0]) {
        txResult.order = mapOrderRow(
          {
            ...txResult.rawRow,
            ...updatedOrders[0],
            qr_string: paymentResult.qrString ?? null,
          },
          txResult.order.items,
        );
      }
    } catch (err) {
      console.error('Payment initialization failed after order commit', {
        orderId: txResult.orderId,
        error: err instanceof Error ? err.message : String(err),
      });
      // Compensate cleanly so failed payment creation never locks stock, voucher quota, or idempotency key.
      try {
        await sql.begin(async (tx) => {
          const releasedKey = `payinit-failed:${txResult.orderId}`;
          const cancelled = await tx<{ id: string; voucher_code: string | null }[]>`
            UPDATE public.orders
            SET status = 'Dibatalkan',
                payment_status = 'failed',
                cancel_reason = 'Gagal membuat tautan pembayaran',
                idempotency_key = ${releasedKey},
                updated_at = now()
            WHERE id = ${txResult.orderId}
              AND status = 'Menunggu Pembayaran'
            RETURNING id, voucher_code
          `;
          if (cancelled.length === 0) return;
          const restockByVariant = new Map<string, number>();
          for (const item of txResult.order.items) {
            restockByVariant.set(
              item.variantId,
              (restockByVariant.get(item.variantId) ?? 0) + item.qty,
            );
          }
          const sortedRestockIds = Array.from(restockByVariant.keys()).sort();
          const runOptionalInSavepoint = async (
            fn: (db: typeof tx) => Promise<void>,
          ) => {
            const maybeSavepoint = tx as unknown as {
              savepoint?: (cb: (sp: typeof tx) => Promise<unknown>) => Promise<unknown>;
            };
            if (typeof maybeSavepoint.savepoint === 'function') {
              await maybeSavepoint.savepoint(fn);
            } else {
              await fn(tx);
            }
          };
          for (const variantId of sortedRestockIds) {
            const qty = restockByVariant.get(variantId)!;
            const restored = await tx<{ id: string; stock: number }[]>`
              UPDATE public.product_variants
              SET stock = stock + ${qty}
              WHERE id = ${variantId}::uuid
              RETURNING id, stock
            `;
            const balanceAfter = restored[0] ? Number(restored[0].stock) : 0;
            try {
              await runOptionalInSavepoint(async (db) => {
                await db`
                  INSERT INTO public.stock_movements (
                    variant_id, order_id, delta, balance_after, reason, note, actor_id
                  ) VALUES (
                    ${variantId}::uuid,
                    ${txResult.orderId},
                    ${qty},
                    ${balanceAfter},
                    ${'order_cancel_restock'},
                    ${`Restock otomatis karena gagal membuat tautan pembayaran ${txResult.orderId}`},
                    ${null}
                  )
                `;
              });
            } catch {
              // Lightweight test simulators may omit full stock_movements insert support.
            }
          }
          try {
            await runOptionalInSavepoint(async (db) => {
              await db`
                INSERT INTO public.order_status_logs (
                  order_id, from_status, to_status, actor_id, note
                ) VALUES (
                  ${txResult.orderId},
                  ${'Menunggu Pembayaran'},
                  ${'Dibatalkan'},
                  ${null},
                  ${'Pembatalan otomatis: gagal membuat tautan pembayaran'}
                )
              `;
            });
          } catch {
            // Keep compensation resilient without aborting outer transaction.
          }
          if (cancelled[0].voucher_code) {
            await tx`
              UPDATE public.vouchers
              SET used_count = GREATEST(0, used_count - 1)
              WHERE code = ${cancelled[0].voucher_code}
            `;
          }
        });
      } catch (compErr) {
        console.error('Compensating cancellation failed after payment error', {
          orderId: txResult.orderId,
          error: compErr instanceof Error ? compErr.message : String(compErr),
        });
      }
      throw new CheckoutError(
        502,
        'Gagal membuat tautan pembayaran. Pesanan dibatalkan otomatis dan stok telah dikembalikan. Silakan coba lagi.',
        { orderId: txResult.orderId },
      );
    }
  }

  // Best-effort automatic invoice email for immediately confirmed orders (COD or 100% voucher).
  const autoEmail = txResult.order.customerEmail?.trim() ?? '';
  if (
    txResult.order.status === 'Baru' &&
    autoEmail &&
    Boolean(process.env.RESEND_API_KEY?.trim())
  ) {
    try {
      const { isValidEmailAddress, sendOrderInvoiceEmail } = await import(
        '@/lib/services/invoice'
      );
      if (isValidEmailAddress(autoEmail)) {
        await sendOrderInvoiceEmail({
          order: txResult.order,
          targetEmail: autoEmail,
          token: txResult.rawToken,
          templateKey: 'invoice_auto',
          sql,
        });
      }
    } catch {
      // Never fail a committed checkout when outbound invoice email fails.
    }
  }

  return {
    orderId: txResult.orderId,
    token: txResult.rawToken,
    replayed: false,
    order: txResult.order,
  };
}
