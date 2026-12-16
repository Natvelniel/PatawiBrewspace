import { assertRuntimeConfig } from '@/lib/config/env';
import { getOrderForViewer } from '@/lib/services/order-state';
import {
  adminErrorResponse,
  jsonNoStore,
  resolveOptionalActor,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  assertRuntimeConfig();

  try {
    const { id } = await context.params;
    const url = new URL(request.url);
    const token = url.searchParams.get('token');
    const actor = await resolveOptionalActor(request);
    const order = await getOrderForViewer({ orderId: id, token, actor });

    if (!order) {
      return jsonNoStore({ error: 'Pesanan tidak ditemukan.' }, 404);
    }
    return jsonNoStore({ order }, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'GET /api/orders/[id]',
      'Gagal memuat detail pesanan.',
    );
  }
}
