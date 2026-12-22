import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import {
  createAdminProduct,
  listAdminProducts,
  updateAdminProduct,
} from '@/lib/services/inventory';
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
      prefix: 'admin-read',
      limit: 120,
      windowMs: 60_000,
    });
    if (limited) return limited;
    const admin = await requireAdmin(request);
    const url = new URL(request.url);
    const includeDeleted = url.searchParams.get('includeDeleted') === 'true';
    const result = await listAdminProducts({ includeDeleted }, { actor: admin });
    return jsonNoStore(result, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'GET /api/admin/products',
      'Gagal memuat daftar produk admin.',
    );
  }
}

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'admin-write',
      limit: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;
    const admin = await requireAdmin(request);
    const body = await parseJsonBody(request);
    if (!body.ok) {
      return jsonNoStore({ error: body.error }, 400);
    }

    const product = await createAdminProduct(body.data, { actor: admin });
    return jsonNoStore({ product }, 201);
  } catch (err) {
    return adminErrorResponse(
      err,
      'POST /api/admin/products',
      'Gagal menambahkan produk baru.',
    );
  }
}

export async function PUT(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'admin-write',
      limit: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;
    const admin = await requireAdmin(request);
    const body = await parseJsonBody(request);
    if (!body.ok) {
      return jsonNoStore({ error: body.error }, 400);
    }

    const product = await updateAdminProduct(body.data, { actor: admin });
    return jsonNoStore({ product }, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'PUT /api/admin/products',
      'Gagal memperbarui produk.',
    );
  }
}
