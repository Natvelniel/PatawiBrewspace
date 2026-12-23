import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { getAdminReports } from '@/lib/services/brewspace-ops';
import {
  adminErrorResponse,
  enforceRateLimit,
  jsonNoStore,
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
    const reports = await getAdminReports({ actor: admin });
    return jsonNoStore(reports, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'GET /api/admin/reports',
      'Gagal memuat laporan penjualan.',
    );
  }
}
