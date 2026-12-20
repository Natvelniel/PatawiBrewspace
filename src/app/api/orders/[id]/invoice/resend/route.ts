import { assertRuntimeConfig, getServerEnv } from '@/lib/config/env';
import { getSql } from '@/lib/db/client';
import { getRateLimiter } from '@/lib/adapters/ratelimit';
import { getOrderForViewer } from '@/lib/services/order-state';
import {
  adminErrorResponse,
  getClientIp,
  jsonNoStore,
  parseJsonBody,
  resolveOptionalActor,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

    const rawEmail =
      (typeof payload?.email === 'string' && payload.email.trim()) ||
      order.customerEmail ||
      '';
    const targetEmail = rawEmail.trim().toLowerCase();
    if (!EMAIL_RE.test(targetEmail) || targetEmail.length > 254) {
      return jsonNoStore({ error: 'Email tujuan tidak valid.' }, 400);
    }

    const limiter = getRateLimiter();
    const rl = await limiter.check({
      key: `invoice-resend:${order.id}:${getClientIp(request)}`,
      limit: 5,
      windowMs: 15 * 60_000,
    });
    if (!rl.allowed) {
      return jsonNoStore(
        {
          error: 'Terlalu banyak permintaan kirim ulang invoice. Coba lagi sebentar.',
          retryAfterSeconds: rl.retryAfterSeconds,
        },
        429,
      );
    }

    const env = getServerEnv();
    const sql = getSql();
    const resendApiKey = env.RESEND_API_KEY;
    const from = env.INVOICE_FROM_EMAIL || 'noreply@patawicoffee.id';
    const appUrl = env.APP_BASE_URL.replace(/\/+$/, '');
    const subject = `Invoice ${order.id} - Patawi BrewSpace`;
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1A1410">
        <h2 style="margin:0 0 8px">Invoice Patawi BrewSpace</h2>
        <p style="margin:0 0 16px;color:#6B5E55">Terima kasih. Berikut ringkasan pesanan Anda.</p>
        <p><strong>ID Pesanan:</strong> ${order.id}</p>
        <p><strong>Status:</strong> ${order.status}</p>
        <p><strong>Total:</strong> Rp ${Number(order.grandTotal).toLocaleString('id-ID')}</p>
        <p style="margin-top:20px">
          <a href="${appUrl}/?orderId=${encodeURIComponent(order.id)}"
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
        order_id, channel, target, template_key, payload, status, provider_message_id, sent_at
      ) VALUES (
        ${order.id},
        ${'email'},
        ${targetEmail},
        ${'invoice_resend'},
        ${sql.json({ subject, source: resendApiKey ? 'resend' : 'unconfigured', failureReason })},
        ${status},
        ${providerMessageId},
        ${status === 'sent' ? sql`now()` : null}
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
