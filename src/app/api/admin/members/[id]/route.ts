import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { updateAdminMemberStatus } from '@/lib/services/admin-orders';
import {
  adminErrorResponse,
  enforceRateLimit,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function PATCH(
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
    const body = await parseJsonBody(request);
    if (!body.ok) {
      return jsonNoStore({ error: body.error }, 400);
    }

    const { id } = await context.params;
    const member = await updateAdminMemberStatus(id, body.data, {
      actor: admin,
    });
    return jsonNoStore({ member }, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'PATCH /api/admin/members/[id]',
      'Gagal memperbarui status member.',
    );
  }
}
