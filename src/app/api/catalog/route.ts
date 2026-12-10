import { NextResponse } from 'next/server';
import { assertRuntimeConfig } from '@/lib/config/env';
import { getPublicCatalog } from '@/lib/services/catalog';
import { resolveOptionalActor } from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function GET(request?: Request) {
  assertRuntimeConfig();

  try {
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
