import type { Metadata } from 'next';
import { AdminProductsClient } from '@/components/admin/AdminProductsClient';
import { resolveAdminPageAccess } from '@/lib/auth/admin-page';
import { listAdminProducts } from '@/lib/services/inventory';
import type { AdminProductsResponse } from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Produk & Harga | Admin Patawi',
};

export default async function AdminProductsPage() {
  const access = await resolveAdminPageAccess();
  if (access.status !== 'authorized') {
    return null;
  }

  let initialData: AdminProductsResponse | null = null;
  let initialError: string | null = null;

  try {
    initialData = await listAdminProducts(
      { includeDeleted: false },
      { actor: access.actor },
    );
  } catch (err) {
    console.error('AdminProductsPage SSR failed', err);
    initialError = 'Gagal memuat katalog produk admin. Silakan coba lagi.';
  }

  return (
    <AdminProductsClient
      initialData={initialData}
      initialError={initialError}
    />
  );
}
