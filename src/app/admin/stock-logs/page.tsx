import type { Metadata } from 'next';
import { AdminStockLogsClient } from '@/components/admin/AdminStockLogsClient';
import { resolveAdminPageAccess } from '@/lib/auth/admin-page';
import { listStockMovements } from '@/lib/services/inventory';
import type { StockMovementDto } from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Buku Besar Stok | Admin Patawi',
};

export default async function AdminStockLogsPage() {
  const access = await resolveAdminPageAccess();
  if (access.status !== 'authorized') {
    return null;
  }

  let initialItems: StockMovementDto[] = [];
  let initialNextCursor: string | null = null;
  let initialError: string | null = null;

  try {
    const result = await listStockMovements(
      new Request('http://localhost/api/admin/stock-movements?limit=25'),
      { actor: access.actor },
    );
    initialItems = result.items;
    initialNextCursor = result.nextCursor;
  } catch (err) {
    console.error('AdminStockLogsPage SSR failed', err);
    initialError = 'Gagal memuat riwayat mutasi stok. Silakan coba lagi.';
  }

  return (
    <AdminStockLogsClient
      initialItems={initialItems}
      initialNextCursor={initialNextCursor}
      initialError={initialError}
    />
  );
}
