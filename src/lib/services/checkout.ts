import crypto from 'node:crypto';
import type postgres from 'postgres';
import { getPaymentAdapter, type PaymentAdapter } from '@/lib/adapters/payment';
import { getRateLimiter, type RateLimiter } from '@/lib/adapters/ratelimit';
import { verifyTurnstileToken } from '@/lib/adapters/turnstile';
import { getSql } from '@/lib/db/client';
import {
  resolvePaymentConfig,
  resolveStoreStatusFailClosed,
} from '@/lib/services/catalog';
import type { AuthActor } from '@/lib/services/request-context';
import {
  computeShippingFromConfig,
  ShippingError,
} from '@/lib/services/shipping';
import type {
  CheckoutInput,
  GrindProfile,
  OrderDetail,
  OrderItemDetail,
  OrderStatus,
  PaymentStatus,
  ShippingMethod,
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

interface OrderRow {
  id: string;
  user_id: string | null;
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

async function fetchExistingOrderByIdempotencyKey(
  sql: postgres.Sql,
  idempotencyKey: string,
  actor: AuthActor | null,
): Promise<PlaceOrderResult | null> {
  const rows = await sql<OrderRow[]>`
    SELECT
      id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
      shipping_area_code, courier_name, tracking_number, is_member_pricing,
      subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
      payment_provider, payment_ref, payment_url, expires_at, paid_at, note,
      cancel_reason, created_at, updated_at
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
    order: OrderDetail;
    paymentItems: Array<{
      id: string;
      name: string;
      price: number;
      quantity: number;
    }>;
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
      try {
        const quote = computeShippingFromConfig(
          settingsMap.get('shipping_config'),
          totalWeightGrams,
          data.shippingMethod,
          data.shippingAreaCode,
        );
        shippingCost = quote.shippingCost;
        shippingLabel = quote.label;
      } catch (err) {
        if (err instanceof ShippingError) {
          throw new CheckoutError(err.statusCode, err.message);
        }
        throw err;
      }

      const discountTotal = 0;
      const grandTotal = subtotal + shippingCost - discountTotal;
      const isCod = data.paymentMode === 'cod_pickup';
      const initialStatus: OrderStatus = isCod
        ? 'Baru'
        : 'Menunggu Pembayaran';
      const paymentProvider = isCod
        ? 'cod_pickup'
        : (paymentAdapter?.driver ?? null);
      const expiresAt = isCod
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
          status, payment_status, payment_provider, expires_at, note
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
          ${'unpaid'},
          ${paymentProvider},
          ${expiresAt},
          ${data.note}
        )
        RETURNING
          id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
          shipping_area_code, courier_name, tracking_number, is_member_pricing,
          subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
          payment_provider, payment_ref, payment_url, expires_at, paid_at, note,
          cancel_reason, created_at, updated_at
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
          ${isCod ? 'Pesanan COD / bayar di kedai dibuat' : 'Pesanan dibuat, menunggu pembayaran'}
        )
      `;

      const paymentItems = preparedItems.map((item) => ({
        id: item.sku,
        name: `${item.productNameSnapshot} ${item.sizeGramsSnapshot}g (${item.grindProfile})`.slice(
          0,
          50,
        ),
        price: item.unitPrice,
        quantity: item.qty,
      }));
      if (shippingCost > 0) {
        paymentItems.push({
          id: 'SHIPPING',
          name: shippingLabel.slice(0, 50),
          price: shippingCost,
          quantity: 1,
        });
      }

      return {
        orderId,
        rawToken,
        order: mapOrderRow(
          insertedOrders[0],
          insertedOrderItems.map(mapOrderItemRow),
        ),
        paymentItems,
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
      );
      if (concurrentExisting) {
        return concurrentExisting;
      }
    }
    throw err;
  }

  if (paymentAdapter) {
    try {
      // Execute external payment HTTP calls only after DB locks are released.
      const paymentResult = await paymentAdapter.createPayment({
        orderId: txResult.orderId,
        amount: txResult.order.grandTotal,
        customerName: txResult.order.customerName,
        customerWa: txResult.order.customerWa,
        orderAccessToken: txResult.rawToken,
        items: txResult.paymentItems,
      });

      const updatedOrders = await sql<OrderRow[]>`
        UPDATE public.orders
        SET payment_provider = ${paymentResult.provider},
            payment_ref = ${paymentResult.paymentRef},
            payment_url = ${paymentResult.paymentUrl}
        WHERE id = ${txResult.orderId}
        RETURNING
          id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
          shipping_area_code, courier_name, tracking_number, is_member_pricing,
          subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
          payment_provider, payment_ref, payment_url, expires_at, paid_at, note,
          cancel_reason, created_at, updated_at
      `;

      if (updatedOrders[0]) {
        txResult.order = mapOrderRow(
          updatedOrders[0],
          txResult.order.items,
        );
      }
    } catch (err) {
      console.error('Payment initialization failed after order commit', {
        orderId: txResult.orderId,
        error: err instanceof Error ? err.message : String(err),
      });
      throw new CheckoutError(
        502,
        'Pesanan berhasil dibuat, namun gagal membuat tautan pembayaran. Silakan periksa status pesanan Anda.',
        { orderId: txResult.orderId, token: txResult.rawToken },
      );
    }
  }

  return {
    orderId: txResult.orderId,
    token: txResult.rawToken,
    replayed: false,
    order: txResult.order,
  };
}
