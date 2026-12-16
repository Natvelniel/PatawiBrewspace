import type { Metadata } from 'next';
import { AdminDashboardView } from '@/components/brewspace/AdminDashboardView';
import { resolveAdminPageAccess } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Roastery Station Admin | Patawi Coffee Roastery',
};

export default async function AdminOverviewPage() {
  const access = await resolveAdminPageAccess();
  if (access.status !== 'authorized') {
    return null;
  }

  return <AdminDashboardView actor={access.actor} />;
}
