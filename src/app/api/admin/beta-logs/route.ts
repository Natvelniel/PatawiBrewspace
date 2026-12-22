import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig, getServerEnv } from '@/lib/config/env';
import { listBetaNotificationLogs } from '@/lib/services/admin-orders';
import {
  adminErrorResponse,
  enforceRateLimit,
  jsonNoStore,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  // Disabled in production before hitting rate-limiter or auth backend.
  if (getServerEnv().APP_ENV === 'production') {
    return jsonNoStore({ error: 'Not found' }, 404);
  }

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'admin-read',
      limit: 120,
      windowMs: 60_000,
    });
    if (limited) return limited;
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
