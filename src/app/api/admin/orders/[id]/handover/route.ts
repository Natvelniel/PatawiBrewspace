import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { handoverOrderToCourier } from '@/lib/services/brewspace-ops';
import { adminErrorResponse, jsonNoStore } from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  assertRuntimeConfig();

  try {
    const admin = await requireAdmin(request);
    const { id } = await context.params;
    const order = await handoverOrderToCourier(id, { actor: admin });
    return jsonNoStore({ order }, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'POST /api/admin/orders/[id]/handover',
      'Gagal menyerahkan pesanan ke armada kurir.',
    );
  }
}
