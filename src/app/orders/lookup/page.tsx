import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function OrderLookupPage() {
  redirect('/?tab=tracking');
}
