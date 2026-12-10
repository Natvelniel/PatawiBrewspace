import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { softDeleteAdminProduct } from '@/lib/services/inventory';
import { adminErrorResponse, jsonNoStore } from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  assertRuntimeConfig();

  try {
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
