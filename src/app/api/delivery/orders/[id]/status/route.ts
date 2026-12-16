import { z } from 'zod';
import { assertRuntimeConfig } from '@/lib/config/env';
import { advanceDeliveryOrderStatus } from '@/lib/services/brewspace-ops';
import {
  adminErrorResponse,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

const deliveryActionSchema = z
  .object({
    action: z.enum(['pickup', 'deliver']),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  assertRuntimeConfig();

  try {
    const body = await parseJsonBody(request);
    if (!body.ok) {
      return jsonNoStore({ error: body.error }, 400);
    }

    const parsed = deliveryActionSchema.safeParse(body.data);
    if (!parsed.success) {
      return jsonNoStore(
        {
          error:
            parsed.error.issues[0]?.message ??
            'Aksi pengantaran tidak valid (gunakan pickup atau deliver).',
        },
        400,
      );
    }

    const { id } = await context.params;
    const order = await advanceDeliveryOrderStatus(id, parsed.data.action, request);
    return jsonNoStore({ order }, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'PATCH /api/delivery/orders/[id]/status',
      'Gagal memperbarui status pengantaran.',
    );
  }
}
