import { assertRuntimeConfig } from '@/lib/config/env';
import {
  getUserFavorites,
  toggleUserFavorite,
} from '@/lib/services/brewspace-ops';
import {
  adminErrorResponse,
  enforceRateLimit,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'favorites-read',
      limit: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const favorites = await getUserFavorites(request);
    return jsonNoStore({ favorites }, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'GET /api/favorites',
      'Gagal memuat daftar favorit.',
    );
  }
}

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'favorites-toggle',
      limit: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const body = await parseJsonBody(request);
    if (!body.ok) {
      return jsonNoStore({ error: body.error }, 400);
    }

    const productId =
      typeof (body.data as { productId?: unknown })?.productId === 'string'
        ? (body.data as { productId: string }).productId
        : '';
    const result = await toggleUserFavorite(productId, request);
    return jsonNoStore(result, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'POST /api/favorites',
      'Gagal memperbarui daftar favorit.',
    );
  }
}
