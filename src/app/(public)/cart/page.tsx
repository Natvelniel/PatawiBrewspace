import type { Metadata } from 'next';
import { CartView } from '@/components/cart/CartView';
import { getPublicCatalog } from '@/lib/services/catalog';
import { resolveOptionalActor } from '@/lib/services/request-context';
import type { CatalogResponse } from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Keranjang Belanja | Patawi Coffee Roastery',
  description:
    'Tinjau biji kopi, ukuran kemasan, dan profil gilingan di keranjang belanja Anda.',
};

export default async function CartPage() {
  let initialCatalog: CatalogResponse | null = null;

  try {
    const actor = await resolveOptionalActor();
    initialCatalog = await getPublicCatalog({ actor });
  } catch (err) {
    console.error('Cart catalog sync SSR failed', err);
    initialCatalog = null;
  }

  return <CartView initialCatalog={initialCatalog} />;
}
