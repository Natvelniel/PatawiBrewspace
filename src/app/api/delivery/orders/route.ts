import { assertRuntimeConfig } from '@/lib/config/env';
import { getDeliveryDashboard } from '@/lib/services/brewspace-ops';
import { adminErrorResponse, jsonNoStore } from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  try {
    const dashboard = await getDeliveryDashboard(request);
    return jsonNoStore(dashboard, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'GET /api/delivery/orders',
      'Gagal memuat daftar tugas pengantaran.',
    );
  }
}
