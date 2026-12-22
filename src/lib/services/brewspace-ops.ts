import {
  requireUser,
  resolveAdminActor,
  type AdminActorDeps,
  type AuthGuardDeps,
} from '@/lib/auth/guards';
import { getSql } from '@/lib/db/client';
import { ServiceHttpError } from '@/lib/services/request-context';
import type { AdminReportsResponse } from '@/lib/types/domain';

export class BrewSpaceOpsError extends ServiceHttpError {
  constructor(statusCode: number, message: string) {
    super(statusCode, message);
    this.name = 'BrewSpaceOpsError';
  }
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
      paid_orders_count: string | number;
    }[]>`
      SELECT
        COALESCE(SUM(grand_total) FILTER (WHERE payment_status = 'paid' AND status NOT IN ('Dibatalkan', 'Kedaluwarsa')), 0) AS total_revenue,
        COUNT(*) FILTER (WHERE status = 'Selesai' AND payment_status = 'paid') AS completed_orders_count,
        COUNT(*) FILTER (WHERE status NOT IN ('Dibatalkan', 'Kedaluwarsa')) AS total_orders_count,
        COUNT(*) FILTER (WHERE payment_status = 'paid' AND status NOT IN ('Dibatalkan', 'Kedaluwarsa')) AS paid_orders_count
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
        to_char(COALESCE(paid_at, created_at) AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS date_key,
        COALESCE(SUM(grand_total), 0) AS revenue,
        COUNT(*) AS orders_count
      FROM public.orders
      WHERE payment_status = 'paid'
        AND status NOT IN ('Dibatalkan', 'Kedaluwarsa')
        AND (COALESCE(paid_at, created_at) AT TIME ZONE 'Asia/Jakarta') >= (date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') - interval '6 days')
      GROUP BY 1
      ORDER BY 1 ASC
    `,
  ]);

  const agg = aggRows[0];
  const totalRevenue = Number(agg?.total_revenue ?? 0);
  const completedOrdersCount = Number(agg?.completed_orders_count ?? 0);
  const totalOrdersCount = Number(agg?.total_orders_count ?? 0);
  const paidOrdersCount = Number(agg?.paid_orders_count ?? completedOrdersCount);
  const aov =
    paidOrdersCount > 0 ? Math.round(totalRevenue / paidOrdersCount) : 0;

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
    try {
      await sql`
        INSERT INTO public.user_favorites (user_id, product_id)
        VALUES (${user.id}::uuid, ${trimmed})
        ON CONFLICT DO NOTHING
      `;
    } catch (err) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: unknown }).code === '23503'
      ) {
        throw new BrewSpaceOpsError(404, 'Produk tidak ditemukan.');
      }
      throw err;
    }
    favorited = true;
  }

  const favorites = await getUserFavorites(request, {
    ...deps,
    sql,
    resolveActor: async () => ({ userId: user.id, emailConfirmed: true }),
  });

  return { favorited, favorites };
}
