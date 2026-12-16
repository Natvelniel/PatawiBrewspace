import { assertRuntimeConfig, getServerEnv } from '@/lib/config/env';
import { getSql } from '@/lib/db/client';
import { getOrderForViewer } from '@/lib/services/order-state';
import {
  adminErrorResponse,
  jsonNoStore,
  parseJsonBody,
  resolveOptionalActor,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  assertRuntimeConfig();

  try {
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const payload = (body.ok ? body.data : {}) as {
      token?: string;
      email?: string;
    };

    const actor = await resolveOptionalActor(request);
    const order = await getOrderForViewer({
      orderId: id,
      token: typeof payload?.token === 'string' ? payload.token : null,
      actor,
    });

    if (!order) {
      return jsonNoStore({ error: 'Pesanan tidak ditemukan.' }, 404);
    }

    const targetEmail =
      (typeof payload?.email === 'string' && payload.email.trim()) ||
      order.customerEmail ||
      'pelanggan@patawicoffee.id';

    const env = getServerEnv();
    const sql = getSql();
    const driver = env.APP_ENV === 'production' ? 'email_smtp' : 'mock_preview';
    const status = env.APP_ENV === 'production' ? 'queued' : 'mock_preview';

    await sql`
      INSERT INTO public.notification_logs (
        order_id, channel, driver, recipient, template_key, message_body, status, metadata
      ) VALUES (
        ${order.id},
        'email',
        ${driver},
        ${targetEmail},
        'invoice_resend',
        ${`Invoice resmi #${order.id} senilai Rp ${order.grandTotal.toLocaleString('id-ID')} (PPN 11% termasuk)`},
        ${status},
        ${JSON.stringify({ grandTotal: order.grandTotal, ppnAmount: order.ppnAmount ?? 0 })}::jsonb
      )
    `;

    return jsonNoStore(
      {
        sent: true,
        recipient: targetEmail,
        driver,
        message: `Invoice #${order.id} telah dikirim ke ${targetEmail}.`,
      },
      200,
    );
  } catch (err) {
    return adminErrorResponse(
      err,
      'POST /api/orders/[id]/invoice/resend',
      'Gagal mengirim ulang invoice.',
    );
  }
}
