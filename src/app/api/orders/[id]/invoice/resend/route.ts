import { assertRuntimeConfig, getServerEnv } from '@/lib/config/env';
import { getSql } from '@/lib/db/client';
import { getOrderForViewer } from '@/lib/services/order-state';
import {
  adminErrorResponse,
  enforceRateLimit,
  jsonNoStore,
  parseJsonBody,
  resolveOptionalActor,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
    if (!EMAIL_RE.test(targetEmail) || targetEmail.length > 254) {
      return jsonNoStore({ error: 'Email tujuan tidak valid.' }, 400);
    }

    const env = getServerEnv();
    const sql = getSql();
    const resendApiKey = env.RESEND_API_KEY;
    const from = env.INVOICE_FROM_EMAIL || 'noreply@patawicoffee.id';
    const appUrl = env.APP_BASE_URL.replace(/\/+$/, '');
    const safeOrderId = escapeHtml(order.id);
    const safeStatus = escapeHtml(order.status);
    const guestToken =
      typeof payload?.token === 'string' && payload.token.trim()
        ? payload.token.trim()
        : '';
    const orderLink = guestToken
      ? `${appUrl}/orders/${encodeURIComponent(order.id)}?token=${encodeURIComponent(guestToken)}`
      : `${appUrl}/orders/${encodeURIComponent(order.id)}`;
    const safeOrderLink = escapeHtml(orderLink);
    const subject = `Invoice ${order.id} - Patawi BrewSpace`;
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1A1410">
        <h2 style="margin:0 0 8px">Invoice Patawi BrewSpace</h2>
        <p style="margin:0 0 16px;color:#6B5E55">Terima kasih. Berikut ringkasan pesanan Anda.</p>
        <p><strong>ID Pesanan:</strong> ${safeOrderId}</p>
        <p><strong>Status:</strong> ${safeStatus}</p>
        <p><strong>Total:</strong> Rp ${Number(order.grandTotal).toLocaleString('id-ID')}</p>
        <p style="margin-top:20px">
          <a href="${safeOrderLink}"
             style="display:inline-block;background:#2C1810;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">
            Lihat Pesanan
          </a>
        </p>
      </div>
    `;

    let providerMessageId: string | null = null;
    let status: 'sent' | 'mock_preview' | 'failed' = 'mock_preview';
    let failureReason: string | null = null;

    if (resendApiKey) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [targetEmail],
          subject,
          html,
        }),
      });

      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { id?: string };
        providerMessageId = data.id ?? null;
        status = 'sent';
      } else {
        const errText = await res.text().catch(() => 'Resend error');
        status = 'failed';
        failureReason = errText.slice(0, 500);
      }
    } else {
      // No fake "sent": report as unavailable so operators know SMTP/provider is not configured.
      status = 'failed';
      failureReason = 'RESEND_API_KEY not configured';
    }

    await sql`
      INSERT INTO public.notification_logs (
        order_id, channel, driver, recipient, template_key, message_body, status, metadata
      ) VALUES (
        ${order.id},
        ${'email'},
        ${resendApiKey ? 'resend' : 'unconfigured'},
        ${targetEmail},
        ${'invoice_resend'},
        ${subject},
        ${status},
        ${sql.json({ providerMessageId, failureReason })}
      )
    `;

    if (status !== 'sent') {
      const code = resendApiKey ? 502 : 503;
      return jsonNoStore(
        {
          error: resendApiKey
            ? 'Gagal mengirim invoice. Coba lagi nanti.'
            : 'Layanan email belum dikonfigurasi (RESEND_API_KEY kosong).',
          status,
        },
        code,
      );
    }

    return jsonNoStore({ ok: true, status, target: targetEmail }, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'POST /api/orders/[id]/invoice/resend',
      'Gagal mengirim ulang invoice.',
    );
  }
}
