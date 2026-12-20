import type { Metadata } from 'next';
import { AdminOverviewClient } from '@/components/admin/AdminOverviewClient';
import { resolveAdminPageAccess } from '@/lib/auth/admin-page';
import { getAdminOverview } from '@/lib/services/admin-orders';
import { getAdminReports } from '@/lib/services/brewspace-ops';
import type {
  AdminOverviewDto,
  AdminReportsResponse,
} from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Ringkasan | Admin Patawi',
};

export default async function AdminOverviewPage() {
  const access = await resolveAdminPageAccess();
  if (access.status !== 'authorized') {
    return null;
  }

  let initialOverview: AdminOverviewDto | null = null;
  let initialReports: AdminReportsResponse | null = null;
  let initialError: string | null = null;

  try {
    const [overview, reports] = await Promise.all([
      getAdminOverview({ actor: access.actor }),
      getAdminReports({ actor: access.actor }).catch((err) => {
        console.error('AdminOverviewPage reports SSR failed', err);
        return null;
      }),
    ]);
    initialOverview = overview;
    initialReports = reports;
  } catch (err) {
    console.error('AdminOverviewPage SSR failed', err);
    initialError = 'Gagal memuat ringkasan operasional. Silakan coba lagi.';
  }

  return (
    <AdminOverviewClient
      initialOverview={initialOverview}
      initialReports={initialReports}
      initialError={initialError}
    />
  );
}
