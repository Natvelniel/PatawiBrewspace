import { CatalogExplorer } from '@/components/catalog/CatalogExplorer';
import { getPublicCatalog } from '@/lib/services/catalog';
import { resolveOptionalActor } from '@/lib/services/request-context';
import type { CatalogResponse } from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export default async function StorefrontPage() {
  let initialCatalog: CatalogResponse | null = null;
  let initialError: string | null = null;

  try {
    const actor = await resolveOptionalActor();
    initialCatalog = await getPublicCatalog({ actor });
  } catch (err) {
    console.error('Storefront catalog SSR failed', err);
    initialError = 'Gagal memuat katalog. Coba lagi.';
  }

  return (
    <CatalogExplorer
      initialCatalog={initialCatalog}
      initialError={initialError}
    />
  );
}
