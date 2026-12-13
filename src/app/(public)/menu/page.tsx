import type { Metadata } from 'next';
import { QrMenuList } from '@/components/catalog/QrMenuList';
import { getPublicCatalog } from '@/lib/services/catalog';
import { resolveOptionalActor } from '@/lib/services/request-context';
import type { CatalogResponse } from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'QR Menu Kedai | Patawi Coffee Roastery',
  description:
    'Menu digital meja kedai Patawi Coffee Roastery untuk pemesanan cepat biji kopi sangrai.',
};

export default async function QrMenuPage() {
  let initialCatalog: CatalogResponse | null = null;
  let initialError: string | null = null;

  try {
    const actor = await resolveOptionalActor();
    initialCatalog = await getPublicCatalog({ actor });
  } catch (err) {
    console.error('QR menu SSR failed', err);
    initialError = 'Gagal memuat menu kedai. Coba lagi.';
  }

  return (
    <QrMenuList
      initialCatalog={initialCatalog}
      initialError={initialError}
    />
  );
}
