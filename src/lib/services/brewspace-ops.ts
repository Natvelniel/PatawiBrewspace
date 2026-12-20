import type postgres from 'postgres';
import {
  requireDelivery,
  requireUser,
  resolveAdminActor,
  type AdminActorDeps,
  type AuthGuardDeps,
} from '@/lib/auth/guards';
import { getSql } from '@/lib/db/client';
import {
  mapOrderDetail,
  mapOrderItemRow,
  mapStatusLogRow,
  type OrderItemRow,
  type OrderRow,
  type OrderStatusLogRow,
} from '@/lib/services/order-state';
import { ServiceHttpError, toIsoString } from '@/lib/services/request-context';
import type {
  AdminReportsResponse,
  DeliveryDashboardResponse,
  DeliveryEarningDto,
  OrderDetail,
  OrderItemDetail,
  OrderStatus,
  OrderStatusLogDto,
} from '@/lib/types/domain';

export class BrewSpaceOpsError extends ServiceHttpError {
  constructor(statusCode: number, message: string) {
    super(statusCode, message);
    this.name = 'BrewSpaceOpsError';
  }
}

const ORDER_SELECT_COLUMNS = `
  id, user_id, customer_name, customer_wa, shipping_method, shipping_address,
  shipping_area_code, courier_name, tracking_number, is_member_pricing,
  subtotal, shipping_cost, discount_total, grand_total, status, payment_status,
  payment_provider, payment_ref, payment_url, expires_at, paid_at, note,
  cancel_reason, created_at, updated_at,
  fulfillment_type, courier_service, customer_email, destination_city, postal_code,
  is_guest, voucher_code, ready_for_delivery, handed_over_at, picked_up_at,
  delivered_at, assigned_courier_id, pickup_pin, ppn_amount, courier_commission, qr_string
`;

async function hydrateOrders(
  sql: postgres.Sql,
  orderRows: OrderRow[],
): Promise<OrderDetail[]> {
  if (orderRows.length === 0) return [];
  const orderIds = orderRows.map((r) => r.id);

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

  return orderRows.map((row) =>
    mapOrderDetail(
      row,
      itemsByOrder.get(row.id) ?? [],
      logsByOrder.get(row.id) ?? [],
    ),
  );
}

/**
 * Admin Handover Gate: marks a paid/prepared delivery order ready_for_delivery = true
 * and moves it into Courier DO active queue.
 */
export async function handoverOrderToCourier(
  orderId: string,
  deps?: AdminActorDeps,
): Promise<OrderDetail> {
  const admin = await resolveAdminActor(deps);
  const trimmedId = orderId.trim();
  if (!trimmedId) {
    throw new BrewSpaceOpsError(400, 'ID pesanan wajib diisi.');
  }

  const sql = deps?.sql ?? getSql();

  return sql.begin(async (tx) => {
    const rows = await tx.unsafe<OrderRow[]>(
      `SELECT ${ORDER_SELECT_COLUMNS} FROM public.orders WHERE id = $1 FOR UPDATE`,
      [trimmedId],
    );
    const order = rows[0];
    if (!order) {
      throw new BrewSpaceOpsError(404, 'Pesanan tidak ditemukan.');
    }
    if ((order.fulfillment_type ?? 'delivery') !== 'delivery') {
      throw new BrewSpaceOpsError(
        409,
        'Pesanan Pick Up tidak diserahkan ke kurir DO.',
      );
    }
    if (
      order.status === 'Menunggu Pembayaran' &&
      order.payment_status !== 'paid'
    ) {
      throw new BrewSpaceOpsError(
        409,
        'Pembayaran belum lunas. Verifikasi pembayaran sebelum serah terima kurir.',
      );
    }
    if (order.status === 'Dibatalkan' || order.status === 'Kedaluwarsa') {
      throw new BrewSpaceOpsError(409, 'Pesanan yang dibatalkan tidak dapat diserahkan.');
    }

    const nextStatus: OrderStatus =
      order.status === 'Selesai' ? 'Selesai' : 'Dikirim';
    const courierLabel =
      order.courier_name ||
      (order.courier_service?.startsWith('jne')
        ? 'JNE Mitra Ekspedisi'
        : 'Kurir In-House Patawi');
    const trackingNumber =
      order.tracking_number ||
      (order.courier_service?.startsWith('jne')
        ? `JNE${Date.now().toString().slice(-8)}ID`
        : `GS-${trimmedId}`);

    const updatedRows = await tx.unsafe<OrderRow[]>(
      `
      UPDATE public.orders
      SET ready_for_delivery = true,
          handed_over_at = COALESCE(handed_over_at, now()),
          status = $2,
          courier_name = $3,
          tracking_number = $4
      WHERE id = $1
      RETURNING ${ORDER_SELECT_COLUMNS}
      `,
      [trimmedId, nextStatus, courierLabel, trackingNumber],
    );

    if (order.status !== nextStatus || !order.ready_for_delivery) {
      await tx`
        INSERT INTO public.order_status_logs (
          order_id, from_status, to_status, actor_id, note
        ) VALUES (
          ${trimmedId},
          ${order.status},
          ${nextStatus},
          ${admin.id}::uuid,
          ${'Pesanan lolos QC roastery dan diserahkan ke armada Kurir DO'}
        )
      `;
    }

    const hydrated = await hydrateOrders(
      tx as unknown as postgres.Sql,
      updatedRows,
    );
    return hydrated[0];
  });
}

export async function getDeliveryDashboard(
  request?: Request,
  deps?: AuthGuardDeps,
): Promise<DeliveryDashboardResponse> {
  const actor = deps?.sql && deps.resolveActor
    ? await requireDelivery(request, deps)
    : await requireDelivery(request, deps);

  const sql = deps?.sql ?? getSql();

  const [deliveryRows, earningRows, earningAggRows] = await Promise.all([
    sql.unsafe<OrderRow[]>(`
      SELECT ${ORDER_SELECT_COLUMNS}
      FROM public.orders
      WHERE fulfillment_type = 'delivery'
        AND status NOT IN ('Menunggu Pembayaran', 'Dibatalkan', 'Kedaluwarsa')
      ORDER BY created_at DESC
      LIMIT 100
    `),
    sql<{
      id: string;
      order_id: string;
      amount: number;
      status: 'credited' | 'paid_out';
      created_at: string | Date;
    }[]>`
      SELECT id, order_id, amount, status, created_at
      FROM public.courier_earnings
      WHERE courier_id = ${actor.id}::uuid
      ORDER BY created_at DESC
      LIMIT 50
    `,
    sql<{ total_earnings: string | number; today_earnings: string | number }[]>`
      SELECT
        COALESCE(SUM(amount), 0) AS total_earnings,
        COALESCE(SUM(amount) FILTER (
          WHERE (created_at AT TIME ZONE 'Asia/Jakarta')::date = (now() AT TIME ZONE 'Asia/Jakarta')::date
        ), 0) AS today_earnings
      FROM public.courier_earnings
      WHERE courier_id = ${actor.id}::uuid
    `,
  ]);

  const hydrated = await hydrateOrders(sql, deliveryRows);
  const activeOrders = hydrated.filter(
    (o) => o.readyForDelivery && o.status !== 'Selesai',
  );
  const pendingRoasteryOrders = hydrated.filter(
    (o) => !o.readyForDelivery && o.status !== 'Selesai',
  );
  const historyOrders = hydrated.filter((o) => o.status === 'Selesai');

  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
  }).format(new Date());

  const recentEntries: DeliveryEarningDto[] = earningRows.map((r) => ({
    id: r.id,
    orderId: r.order_id,
    amount: Number(r.amount),
    status: r.status,
    createdAt: toIsoString(r.created_at) ?? new Date().toISOString(),
  }));

  const totalEarnings = Number(earningAggRows[0]?.total_earnings ?? 0);
  const todayEarnings = Number(earningAggRows[0]?.today_earnings ?? 0);

  return {
    courier: {
      id: actor.id,
      fullName: actor.fullName || 'Kurir Patawi',
      phoneWa: actor.phoneWa,
      avatarUrl: actor.avatarUrl || '/assets/9e21e.png',
      courierVehicle: actor.courierVehicle || 'Honda Vario 160 Hitam',
      courierPlate: actor.courierPlate || 'B 4521 SRX',
      courierStatus: actor.courierStatus || 'available',
    },
    activeOrders,
    pendingRoasteryOrders,
    historyOrders,
    earnings: {
      totalEarnings,
      todayEarnings,
      completedCount: historyOrders.length,
      recentEntries,
    },
  };
}

/**
 * Courier DO progression: only permitted on delivery orders where ready_for_delivery = true.
 */
export async function advanceDeliveryOrderStatus(
  orderId: string,
  action: 'pickup' | 'deliver',
  request?: Request,
  deps?: AuthGuardDeps,
): Promise<OrderDetail> {
  const actor = await requireDelivery(request, deps);
  const trimmedId = orderId.trim();
  if (!trimmedId) {
    throw new BrewSpaceOpsError(400, 'ID pesanan wajib diisi.');
  }

  const sql = deps?.sql ?? getSql();

  return sql.begin(async (tx) => {
    const rows = await tx.unsafe<OrderRow[]>(
      `SELECT ${ORDER_SELECT_COLUMNS} FROM public.orders WHERE id = $1 FOR UPDATE`,
      [trimmedId],
    );
    const order = rows[0];
    if (!order) {
      throw new BrewSpaceOpsError(404, 'Pesanan tidak ditemukan.');
    }
    if ((order.fulfillment_type ?? 'delivery') !== 'delivery') {
      throw new BrewSpaceOpsError(409, 'Pesanan ini bukan pengantaran kurir.');
    }
    if (order.assigned_courier_id && order.assigned_courier_id !== actor.id) {
      throw new BrewSpaceOpsError(403, 'Pesanan ini ditugaskan ke kurir lain.');
    }
    if (order.payment_status !== 'paid') {
      throw new BrewSpaceOpsError(409, 'Pesanan belum lunas.');
    }
    if (!order.ready_for_delivery) {
      throw new BrewSpaceOpsError(
        409,
        'Pesanan belum diserahkan oleh Admin Roastery (Handover Gate).',
      );
    }
    if (order.status === 'Dibatalkan' || order.status === 'Kedaluwarsa') {
      throw new BrewSpaceOpsError(409, 'Pesanan sudah ditutup.');
    }
    if (order.status === 'Selesai') {
      throw new BrewSpaceOpsError(409, 'Pesanan ini sudah selesai diterima.');
    }

    let updatedRows: OrderRow[];
    if (action === 'pickup') {
      // Only allow pickup from expected states.
      if (order.status !== 'Dikirim' && order.status !== 'Siap Diambil' && order.status !== 'Diproses' && order.status !== 'Baru') {
        throw new BrewSpaceOpsError(409, 'Status pesanan tidak valid untuk diambil kurir.');
      }
      updatedRows = await tx.unsafe<OrderRow[]>(
        `
        UPDATE public.orders
        SET status = 'Dikirim',
            picked_up_at = COALESCE(picked_up_at, now()),
            handed_over_at = COALESCE(handed_over_at, now()),
            assigned_courier_id = COALESCE(assigned_courier_id, $2::uuid)
        WHERE id = $1
        RETURNING ${ORDER_SELECT_COLUMNS}
        `,
        [trimmedId, actor.id],
      );
      if (order.status !== 'Dikirim') {
        await tx`
          INSERT INTO public.order_status_logs (
            order_id, from_status, to_status, actor_id, note
          ) VALUES (
            ${trimmedId},
            ${order.status},
            'Dikirim',
            ${actor.id}::uuid,
            ${'Paket di-pickup kurir ' + (actor.fullName || 'Mitra DO')}
          )
        `;
      }
    } else {
      if (order.status !== 'Dikirim') {
        throw new BrewSpaceOpsError(409, 'Pesanan harus berstatus Dikirim sebelum diselesaikan kurir.');
      }
      if (!order.picked_up_at) {
        throw new BrewSpaceOpsError(409, 'Pesanan belum tercatat diambil kurir.');
      }
      updatedRows = await tx.unsafe<OrderRow[]>(
        `
        UPDATE public.orders
        SET status = 'Selesai',
            picked_up_at = COALESCE(picked_up_at, now()),
            delivered_at = COALESCE(delivered_at, now()),
            assigned_courier_id = COALESCE(assigned_courier_id, $2::uuid)
        WHERE id = $1
        RETURNING ${ORDER_SELECT_COLUMNS}
        `,
        [trimmedId, actor.id],
      );

      await tx`
        INSERT INTO public.order_status_logs (
          order_id, from_status, to_status, actor_id, note
        ) VALUES (
          ${trimmedId},
          ${order.status},
          'Selesai',
          ${actor.id}::uuid,
          ${'Pesanan diterima pelanggan & dikonfirmasi oleh Kurir DO'}
        )
      `;

      const commission = Math.max(0, Number(order.courier_commission ?? 0));
      if (commission > 0) {
        await tx`
          INSERT INTO public.courier_earnings (courier_id, order_id, amount, status)
          VALUES (${actor.id}::uuid, ${trimmedId}, ${commission}, 'credited')
          ON CONFLICT (order_id) DO NOTHING
        `;
      }

      if (order.user_id) {
        const pointsEarned = Math.max(
          10,
          Math.floor(Number(order.grand_total) / 10000) * 10,
        );
        await tx`
          UPDATE public.user_profiles
          SET loyalty_points = loyalty_points + ${pointsEarned}
          WHERE id = ${order.user_id}::uuid
        `;
      }
    }

    const hydrated = await hydrateOrders(
      tx as unknown as postgres.Sql,
      updatedRows,
    );
    return hydrated[0];
  });
}

export async function getAdminReports(
  deps?: AdminActorDeps,
): Promise<AdminReportsResponse> {
  await resolveAdminActor(deps);
  const sql = deps?.sql ?? getSql();

  const [aggRows, stockRows, dailyRows] = await Promise.all([
    sql<{
      total_revenue: string | number;
      completed_orders_count: string | number;
      total_orders_count: string | number;
    }[]>`
      SELECT
        COALESCE(SUM(grand_total) FILTER (WHERE payment_status = 'paid' AND status NOT IN ('Dibatalkan', 'Kedaluwarsa')), 0) AS total_revenue,
        COUNT(*) FILTER (WHERE status = 'Selesai' AND payment_status = 'paid') AS completed_orders_count,
        COUNT(*) FILTER (WHERE status NOT IN ('Dibatalkan', 'Kedaluwarsa')) AS total_orders_count
      FROM public.orders
    `,
    sql<{ total_stock_grams: string | number; low_stock_count: string | number }[]>`
      SELECT
        COALESCE(SUM(pv.stock * pv.size_grams), 0) AS total_stock_grams,
        COUNT(*) FILTER (WHERE pv.stock <= 5) AS low_stock_count
      FROM public.product_variants pv
      INNER JOIN public.products p ON p.id = pv.product_id
      WHERE pv.is_active = true AND p.is_active = true AND p.deleted_at IS NULL
    `,
    sql<{ date_key: string; revenue: string | number; orders_count: string | number }[]>`
      SELECT
        to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS date_key,
        COALESCE(SUM(grand_total), 0) AS revenue,
        COUNT(*) AS orders_count
      FROM public.orders
      WHERE payment_status = 'paid'
        AND status NOT IN ('Dibatalkan', 'Kedaluwarsa')
        AND (created_at AT TIME ZONE 'Asia/Jakarta') >= (date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') - interval '6 days')
      GROUP BY 1
      ORDER BY 1 ASC
    `,
  ]);

  const agg = aggRows[0];
  const totalRevenue = Number(agg?.total_revenue ?? 0);
  const completedOrdersCount = Number(agg?.completed_orders_count ?? 0);
  const totalOrdersCount = Number(agg?.total_orders_count ?? 0);
  const aov =
    totalOrdersCount > 0 ? Math.round(totalRevenue / totalOrdersCount) : 0;

  const totalStockKg = Number(
    (Number(stockRows[0]?.total_stock_grams ?? 0) / 1000).toFixed(1),
  );
  const lowStockCount = Number(stockRows[0]?.low_stock_count ?? 0);

  const dayMap = new Map(
    dailyRows.map((d) => [
      d.date_key,
      { revenue: Number(d.revenue), ordersCount: Number(d.orders_count) },
    ]),
  );

  const weekdayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const weeklyRevenue: AdminReportsResponse['weeklyRevenue'] = [];
  const now = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now.getTime() - offset * 86_400_000);
    const dateKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
    }).format(d);
    const dayIdx = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
    const stat = dayMap.get(dateKey);
    weeklyRevenue.push({
      dayLabel: weekdayNames[dayIdx] ?? 'Hr',
      dateKey,
      revenue: stat?.revenue ?? 0,
      ordersCount: stat?.ordersCount ?? 0,
    });
  }

  return {
    totalRevenue,
    completedOrdersCount,
    totalOrdersCount,
    aov,
    totalStockKg,
    lowStockCount,
    weeklyRevenue,
  };
}

export async function getUserFavorites(
  request?: Request,
  deps?: AuthGuardDeps,
): Promise<string[]> {
  const user = await requireUser(request, deps);
  const sql = deps?.sql ?? getSql();
  const rows = await sql<{ product_id: string }[]>`
    SELECT product_id
    FROM public.user_favorites
    WHERE user_id = ${user.id}::uuid
    ORDER BY created_at DESC
  `;
  return rows.map((r) => r.product_id);
}

export async function toggleUserFavorite(
  productId: string,
  request?: Request,
  deps?: AuthGuardDeps,
): Promise<{ favorited: boolean; favorites: string[] }> {
  const user = await requireUser(request, deps);
  const trimmed = productId.trim();
  if (!trimmed) {
    throw new BrewSpaceOpsError(400, 'ID produk wajib diisi.');
  }

  const sql = deps?.sql ?? getSql();
  const existing = await sql<{ product_id: string }[]>`
    SELECT product_id
    FROM public.user_favorites
    WHERE user_id = ${user.id}::uuid AND product_id = ${trimmed}
    LIMIT 1
  `;

  let favorited = false;
  if (existing[0]) {
    await sql`
      DELETE FROM public.user_favorites
      WHERE user_id = ${user.id}::uuid AND product_id = ${trimmed}
    `;
  } else {
    await sql`
      INSERT INTO public.user_favorites (user_id, product_id)
      VALUES (${user.id}::uuid, ${trimmed})
      ON CONFLICT DO NOTHING
    `;
    favorited = true;
  }

  const favorites = await getUserFavorites(request, {
    ...deps,
    sql,
    resolveActor: async () => ({ userId: user.id, emailConfirmed: true }),
  });

  return { favorited, favorites };
}
