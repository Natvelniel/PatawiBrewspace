import type { Metadata } from 'next';
import { DeliveryDashboardView } from '@/components/brewspace/DeliveryDashboardView';
import { resolveDeliveryPageAccess } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Portal Kurir DO | Patawi Coffee Roastery',
};

export default async function DeliveryPage() {
  const access = await resolveDeliveryPageAccess();
  if (access.status !== 'authorized') {
    return null;
  }

  return <DeliveryDashboardView />;
}
