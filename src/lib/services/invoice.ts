import type postgres from 'postgres';
import { getServerEnv, type ServerEnv } from '@/lib/config/env';
import { getSql } from '@/lib/db/client';
import type { OrderDetail } from '@/lib/types/domain';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface SendOrderInvoiceEmailResult {
  sent: boolean;
  status: 'sent' | 'failed';
  providerMessageId: string | null;
  failureReason: string | null;
  configured: boolean;
}

export function isValidEmailAddress(email: string): boolean {
  return email.length <= 254 && EMAIL_RE.test(email);
}

export async function sendOrderInvoiceEmail(params: {
  order: Pick<OrderDetail, 'id' | 'status' | 'grandTotal'>;
  targetEmail: string;
  token?: string | null;
  templateKey?: 'invoice_resend' | 'invoice_auto' | 'late_payment_alert';
  env?: ServerEnv;
  sql?: postgres.Sql;
  fetchFn?: typeof fetch;
}): Promise<SendOrderInvoiceEmailResult> {
  const env = params.env ?? getServerEnv();
  const sql = params.sql ?? getSql();
  const fetchFn = params.fetchFn ?? fetch;
  const resendApiKey = env.RESEND_API_KEY?.trim() ?? '';
  const from = env.INVOICE_FROM_EMAIL?.trim() || 'noreply@patawicoffee.id';
  const appUrl = env.APP_BASE_URL.replace(/\/+$/, '');
  const safeOrderId = escapeHtml(params.order.id);
  const safeStatus = escapeHtml(params.order.status);
  const guestToken = params.token?.trim() ?? '';
  const orderLink = guestToken
    ? `${appUrl}/orders/${encodeURIComponent(params.order.id)}?token=${encodeURIComponent(guestToken)}`
    : `${appUrl}/orders/${encodeURIComponent(params.order.id)}`;
  const safeOrderLink = escapeHtml(orderLink);

  const isAlert = params.templateKey === 'late_payment_alert';
  const subject = isAlert
    ? `[PERINGATAN] Pembayaran Terlambat ${params.order.id} - Patawi BrewSpace`
    : `Invoice ${params.order.id} - Patawi BrewSpace`;
  const html = isAlert
    ? `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1A1410">
        <h2 style="margin:0 0 8px">Peringatan Pembayaran Terlambat</h2>
        <p style="margin:0 0 16px;color:#6B5E55">Webhook pembayaran diterima untuk pesanan yang sudah tidak menahan stok.</p>
        <p><strong>ID Pesanan:</strong> ${safeOrderId}</p>
        <p><strong>Status Saat Ini:</strong> ${safeStatus}</p>
        <p><strong>Total:</strong> Rp ${Number(params.order.grandTotal).toLocaleString('id-ID')}</p>
        <p style="margin-top:20px">Mohon tindak lanjuti refund atau pemenuhan manual di dashboard admin.</p>
      </div>
    `
    : `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1A1410">
        <h2 style="margin:0 0 8px">Invoice Patawi BrewSpace</h2>
        <p style="margin:0 0 16px;color:#6B5E55">Terima kasih. Berikut ringkasan pesanan Anda.</p>
        <p><strong>ID Pesanan:</strong> ${safeOrderId}</p>
        <p><strong>Status:</strong> ${safeStatus}</p>
        <p><strong>Total:</strong> Rp ${Number(params.order.grandTotal).toLocaleString('id-ID')}</p>
        <p style="margin-top:20px">
          <a href="${safeOrderLink}"
             style="display:inline-block;background:#2C1810;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">
            Lihat Pesanan
          </a>
        </p>
      </div>
    `;

  let providerMessageId: string | null = null;
  let status: 'sent' | 'failed' = 'failed';
  let failureReason: string | null = null;

  if (resendApiKey) {
    try {
      const res = await fetchFn('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [params.targetEmail],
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
    } catch (err) {
      status = 'failed';
      failureReason = err instanceof Error ? err.message.slice(0, 500) : 'Resend network error';
    }
  } else {
    status = 'failed';
    failureReason = 'RESEND_API_KEY not configured';
  }

  try {
    await sql`
      INSERT INTO public.notification_logs (
        order_id, channel, driver, recipient, template_key, message_body, status, metadata
      ) VALUES (
        ${params.order.id},
        ${'email'},
        ${resendApiKey ? 'resend' : 'unconfigured'},
        ${params.targetEmail},
        ${params.templateKey ?? 'invoice_resend'},
        ${subject},
        ${status},
        ${sql.json({ providerMessageId, failureReason })}
      )
    `;
  } catch (logErr) {
    console.error('Failed to persist email notification log', {
      orderId: params.order.id,
      error: logErr instanceof Error ? logErr.message : String(logErr),
    });
  }

  return {
    sent: status === 'sent',
    status,
    providerMessageId,
    failureReason,
    configured: Boolean(resendApiKey),
  };
}
