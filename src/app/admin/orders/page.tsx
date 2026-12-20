import type { Metadata } from 'next';
import { OrdersTable } from '@/components/admin/OrdersTable';
import { resolveAdminPageAccess } from '@/lib/auth/admin-page';
import { listAdminOrders } from '@/lib/services/admin-orders';
import type { OrderDetail, OrderStatus } from '@/lib/types/domain';
import { orderStatusSchema } from '@/lib/validators/common';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Kelola Pesanan | Admin Patawi',
};

function readParam(value: string | string[] | undefined): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return (value[0] ?? '').trim();
  return '';
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string | string[];
    q?: string | string[];
    from?: string | string[];
    to?: string | string[];
  }>;
}) {
  const access = await resolveAdminPageAccess();
  if (access.status !== 'authorized') {
    return null;
  }

  const resolvedParams = await searchParams;
  const rawStatus = readParam(resolvedParams.status);
  const parsedStatus = orderStatusSchema.safeParse(rawStatus);
  const statusFilter: OrderStatus | 'all' = parsedStatus.success
    ? parsedStatus.data
    : 'all';
  const query = readParam(resolvedParams.q);
  const from = readParam(resolvedParams.from);
  const to = readParam(resolvedParams.to);

  let initialOrders: OrderDetail[] = [];
  let initialNextCursor: string | null = null;
  let initialError: string | null = null;

  try {
    const qs = new URLSearchParams({ limit: '20' });
    if (statusFilter !== 'all') qs.set('status', statusFilter);
    if (query) qs.set('q', query);
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);

    const result = await listAdminOrders(
      new Request(`http://localhost/api/admin/orders?${qs.toString()}`),
      { actor: access.actor },
    );
    initialOrders = result.items;
    initialNextCursor = result.nextCursor;
  } catch (err) {
    console.error('AdminOrdersPage SSR failed', err);
    initialError =
      err instanceof Error
        ? err.message
        : 'Gagal memuat daftar pesanan admin.';
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-[var(--color-border-strong)] pb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-text-accent)]">
          Operasional Pesanan
        </p>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-[28px]">
          Kelola Pesanan
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Pantau pembayaran, proses sangrai, input nomor resi kurir, dan kelola
          pembatalan dengan restock otomatis.
        </p>
      </div>

      <OrdersTable
        initialOrders={initialOrders}
        initialNextCursor={initialNextCursor}
        initialStatusFilter={statusFilter}
        initialQuery={query}
        initialFrom={from}
        initialTo={to}
        initialError={initialError}
      />
    </div>
  );
}
