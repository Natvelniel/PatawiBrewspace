import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import {
  getAdminSettings,
  updateAdminSettings,
} from '@/lib/services/admin-orders';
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

async function handleUpdate(request: Request) {
  assertRuntimeConfig();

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

  const settings = await updateAdminSettings(body.data, { actor: admin });
  return jsonNoStore(settings, 200);
}

export async function PATCH(request: Request) {
  try {
    return await handleUpdate(request);
  } catch (err) {
    return adminErrorResponse(
      err,
      'PATCH /api/admin/settings',
      'Gagal memperbarui pengaturan toko.',
    );
  }
}

export async function PUT(request: Request) {
  try {
    return await handleUpdate(request);
  } catch (err) {
    return adminErrorResponse(
      err,
      'PUT /api/admin/settings',
      'Gagal memperbarui pengaturan toko.',
    );
  }
}
