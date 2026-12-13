import type { Metadata } from 'next';
import { PublicShell } from '@/components/layout/PublicShell';
import { OrderLookupForm } from '@/components/orders/OrderLookupForm';
import { getOptionalStoreStatus } from '@/lib/services/catalog';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Lacak Pesanan | Patawi Coffee Roastery',
  description:
    'Lacak status pesanan biji kopi Patawi menggunakan ID pesanan dan token akses.',
};

interface OrderLookupPageProps {
  searchParams: Promise<{ orderId?: string | string[] }>;
}

export default async function OrderLookupPage({
  searchParams,
}: OrderLookupPageProps) {
  const [resolvedSearch, storeStatus] = await Promise.all([
    searchParams,
    getOptionalStoreStatus(),
  ]);

  const initialOrderId =
    typeof resolvedSearch.orderId === 'string'
      ? resolvedSearch.orderId.trim()
      : Array.isArray(resolvedSearch.orderId)
        ? (resolvedSearch.orderId[0] ?? '').trim()
        : '';

  return (
    <PublicShell initialStoreStatus={storeStatus}>
      <OrderLookupForm initialOrderId={initialOrderId} />
    </PublicShell>
  );
}
