import type { Metadata } from 'next';
import { AdminOverviewClient } from '@/components/admin/AdminOverviewClient';
import { resolveAdminPageAccess } from '@/lib/auth/admin-page';
import { getAdminOverview } from '@/lib/services/admin-orders';
import type { AdminOverviewDto } from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Ringkasan Admin | Patawi Coffee Roastery',
};

export default async function AdminOverviewPage() {
  const access = await resolveAdminPageAccess();
  if (access.status !== 'authorized') {
    return null;
  }

  let initialOverview: AdminOverviewDto | null = null;
  let initialError: string | null = null;

  try {
    initialOverview = await getAdminOverview({ actor: access.actor });
  } catch (err) {
    console.error('AdminOverviewPage SSR failed', err);
    initialError = 'Gagal memuat ringkasan operasional admin. Silakan coba lagi.';
  }

  return (
    <AdminOverviewClient
      initialOverview={initialOverview}
      initialError={initialError}
    />
  );
}
