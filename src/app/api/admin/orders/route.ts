import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { listAdminOrders } from '@/lib/services/admin-orders';
import { adminErrorResponse, jsonNoStore } from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  try {
    const admin = await requireAdmin(request);
    const result = await listAdminOrders(request, { actor: admin });
    return jsonNoStore(result, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'GET /api/admin/orders',
      'Gagal memuat daftar pesanan admin.',
    );
  }
}
