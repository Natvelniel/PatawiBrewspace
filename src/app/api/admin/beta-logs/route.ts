import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { listBetaNotificationLogs } from '@/lib/services/admin-orders';
import { adminErrorResponse, jsonNoStore } from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  try {
    const admin = await requireAdmin(request);
    const logs = await listBetaNotificationLogs(request, { actor: admin });
    return jsonNoStore(logs, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'GET /api/admin/beta-logs',
      'Gagal memuat log notifikasi beta.',
    );
  }
}
