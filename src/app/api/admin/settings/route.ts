import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import {
  getAdminSettings,
  updateAdminSettings,
} from '@/lib/services/admin-orders';
import {
  adminErrorResponse,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  try {
    const admin = await requireAdmin(request);
    const settings = await getAdminSettings({ actor: admin });
    return jsonNoStore(settings, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'GET /api/admin/settings',
      'Gagal memuat pengaturan toko.',
    );
  }
}

export async function PATCH(request: Request) {
  assertRuntimeConfig();

  try {
    const admin = await requireAdmin(request);
    const body = await parseJsonBody(request);
    if (!body.ok) {
      return jsonNoStore({ error: body.error }, 400);
    }

    const settings = await updateAdminSettings(body.data, { actor: admin });
    return jsonNoStore(settings, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'PATCH /api/admin/settings',
      'Gagal memperbarui pengaturan toko.',
    );
  }
}
