import { assertRuntimeConfig } from '@/lib/config/env';
import {
  isValidEmailAddress,
  sendOrderInvoiceEmail,
} from '@/lib/services/invoice';
import { getOrderForViewer } from '@/lib/services/order-state';
import {
  adminErrorResponse,
  enforceRateLimit,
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
    const ipLimited = await enforceRateLimit(request, {
      prefix: 'invoice-resend-ip',
      limit: 10,
      windowMs: 15 * 60_000,
    });
    if (ipLimited) return ipLimited;

    const { id } = await context.params;
    const orderLimited = await enforceRateLimit(request, {
      prefix: 'invoice-resend-order',
      keySuffix: id,
      limit: 5,
      windowMs: 15 * 60_000,
    });
    if (orderLimited) return orderLimited;

    const body = await parseJsonBody(request);
    if (!body.ok) {
      return jsonNoStore({ error: body.error }, 400);
    }
    const payload = (body.data ?? {}) as {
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

    const requestedEmail =
      typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const orderEmail = (order.customerEmail || '').trim().toLowerCase();
    // Prevent arbitrary email relaying: only allow overriding order.customerEmail when it is empty.
    if (orderEmail && requestedEmail && requestedEmail !== orderEmail) {
      return jsonNoStore(
        { error: 'Email tujuan harus sesuai dengan email pada pesanan.' },
        403,
      );
    }
    const targetEmail = orderEmail || requestedEmail;
    if (!isValidEmailAddress(targetEmail)) {
      return jsonNoStore({ error: 'Email tujuan tidak valid.' }, 400);
    }

    const guestToken =
      typeof payload?.token === 'string' && payload.token.trim()
        ? payload.token.trim()
        : '';

    const result = await sendOrderInvoiceEmail({
      order,
      targetEmail,
      token: guestToken || null,
      templateKey: 'invoice_resend',
    });

    if (!result.sent) {
      const code = result.configured ? 502 : 503;
      return jsonNoStore(
        {
          error: result.configured
            ? 'Gagal mengirim invoice. Coba lagi nanti.'
            : 'Layanan email belum dikonfigurasi (RESEND_API_KEY kosong).',
          status: result.status,
        },
        code,
      );
    }

    return jsonNoStore({ ok: true, status: result.status }, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'POST /api/orders/[id]/invoice/resend',
      'Gagal mengirim ulang invoice.',
    );
  }
}
