import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function OrderLookupPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string }>;
}) {
  const params = await searchParams;
  const orderId = params.orderId?.trim();
  if (orderId) {
    redirect(`/?tab=tracking&orderId=${encodeURIComponent(orderId)}`);
  }
  redirect('/?tab=tracking');
}
