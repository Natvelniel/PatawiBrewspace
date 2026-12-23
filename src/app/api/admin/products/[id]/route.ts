import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { softDeleteAdminProduct, updateAdminProduct } from '@/lib/services/inventory';
import {
  adminErrorResponse,
  enforceRateLimit,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'admin-write',
      limit: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;
    const admin = await requireAdmin(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    if (!body.ok) {
      return jsonNoStore({ error: body.error }, 400);
    }

    const payload =
      body.data && typeof body.data === 'object'
        ? { ...(body.data as Record<string, unknown>), id }
        : { id };
    const product = await updateAdminProduct(payload, { actor: admin });
    return jsonNoStore({ product }, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'PUT /api/admin/products/[id]',
      'Gagal memperbarui produk.',
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'admin-write',
      limit: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;
    const admin = await requireAdmin(request);
    const { id } = await context.params;
    const result = await softDeleteAdminProduct(id, { actor: admin });
    return jsonNoStore(result, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'DELETE /api/admin/products/[id]',
      'Gagal mengarsipkan produk.',
    );
  }
}
