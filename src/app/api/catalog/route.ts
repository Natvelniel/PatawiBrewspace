import { NextResponse } from 'next/server';
import { assertRuntimeConfig } from '@/lib/config/env';
import { getPublicCatalog } from '@/lib/services/catalog';
import {
  enforceRateLimit,
  resolveOptionalActor,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function GET(request?: Request) {
  assertRuntimeConfig();

  try {
    if (request) {
      const limited = await enforceRateLimit(request, {
        prefix: 'catalog-get',
        limit: 120,
        windowMs: 60_000,
      });
      if (limited) return limited;
    }

    const actor = await resolveOptionalActor(request);
    const catalog = await getPublicCatalog({ actor });
    return NextResponse.json(catalog, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('GET /api/catalog failed', err);
    return NextResponse.json(
      { error: 'Gagal memuat katalog produk.' },
      { status: 500 },
    );
  }
}
