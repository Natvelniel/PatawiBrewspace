import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { getAdminOverview } from '@/lib/services/admin-orders';
import { adminErrorResponse, jsonNoStore } from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  try {
    const admin = await requireAdmin(request);
    const overview = await getAdminOverview({ actor: admin });
    return jsonNoStore(overview, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'GET /api/admin/overview',
      'Gagal memuat ringkasan operasional admin.',
    );
  }
}
