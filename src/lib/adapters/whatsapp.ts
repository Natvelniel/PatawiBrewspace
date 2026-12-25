import {
  getServerEnv,
  type ServerEnv,
  type WhatsAppDriver,
} from '@/lib/config/env';
import type { NotificationStatus } from '@/lib/types/domain';
import { normalizeWhatsappNumber } from '@/lib/validators/common';

export interface NotificationLogEntry {
  orderId?: string | null;
  channel: 'whatsapp';
  driver: WhatsAppDriver;
  recipient: string;
  templateKey: string;
  messageBody: string;
  status: NotificationStatus;
  metadata?: Record<string, unknown>;
}

export type NotificationLogWriter = (
  entry: NotificationLogEntry,
) => Promise<string | null>;

export interface SendWhatsappInput {
  to: string;
  message: string;
  orderId?: string | null;
  templateKey?: string;
  metadata?: Record<string, unknown>;
}

export interface SendWhatsappResult {
  driver: WhatsAppDriver;
  recipient: string;
  status: NotificationStatus;
  logId: string | null;
}

export interface WhatsappAdapter {
  readonly driver: WhatsAppDriver;
  send(input: SendWhatsappInput): Promise<SendWhatsappResult>;
}

async function defaultPersistLog(
  entry: NotificationLogEntry,
): Promise<string | null> {
  const { getSql } = await import('@/lib/db/client');
  const sql = getSql();
  const rows = await sql<{ id: string }[]>`
    insert into public.notification_logs (
      order_id,
      channel,
      driver,
      recipient,
      template_key,
      message_body,
      status,
      metadata
    )
    values (
      ${entry.orderId ?? null},
      ${entry.channel},
      ${entry.driver},
      ${entry.recipient},
      ${entry.templateKey},
      ${entry.messageBody},
      ${entry.status},
      ${JSON.stringify(entry.metadata ?? {})}::jsonb
    )
    returning id
  `;
  return rows[0]?.id ?? null;
}

export function formatOrderWhatsappMessage(
  templateKey:
    | 'order_paid'
    | 'order_ready_pickup'
    | 'order_shipped'
    | 'order_cancelled',
  vars: {
    orderId: string;
    customerName: string;
    courierName?: string | null;
    trackingNumber?: string | null;
    cancelReason?: string | null;
  },
): string {
  switch (templateKey) {
    case 'order_paid':
      return `Halo ${vars.customerName}, pembayaran pesanan ${vars.orderId} di Patawi Coffee Roastery sudah diterima. Pesanan Anda segera kami proses.`;
    case 'order_ready_pickup':
      return `Halo ${vars.customerName}, pesanan ${vars.orderId} sudah siap diambil di roastery Patawi Coffee.`;
    case 'order_shipped':
      return `Halo ${vars.customerName}, pesanan ${vars.orderId} telah dikirim via ${vars.courierName ?? 'kurir'} (Resi: ${vars.trackingNumber ?? '-'}).`;
    case 'order_cancelled':
      return `Halo ${vars.customerName}, pesanan ${vars.orderId} dibatalkan. Alasan: ${vars.cancelReason ?? '-'}.`;
  }
}

class MockPreviewWhatsappAdapter implements WhatsappAdapter {
  readonly driver = 'mock_preview' as const;

  constructor(private readonly persistLog: NotificationLogWriter) {}

  async send(input: SendWhatsappInput): Promise<SendWhatsappResult> {
    const recipient = normalizeWhatsappNumber(input.to);
    const logId = await this.persistLog({
      orderId: input.orderId ?? null,
      channel: 'whatsapp',
      driver: this.driver,
      recipient,
      templateKey: input.templateKey ?? 'custom',
      messageBody: input.message,
      status: 'mock_preview',
      metadata: input.metadata,
    });

    return {
      driver: this.driver,
      recipient,
      status: 'mock_preview',
      logId,
    };
  }
}

class HttpWhatsappAdapter implements WhatsappAdapter {
  constructor(
    readonly driver: 'fonnte' | 'wablas',
    private readonly env: ServerEnv,
    private readonly persistLog: NotificationLogWriter,
    private readonly fetchFn: typeof fetch,
  ) {}

  async send(input: SendWhatsappInput): Promise<SendWhatsappResult> {
    if (!this.env.WHATSAPP_API_TOKEN) {
      throw new Error(
        `WHATSAPP_API_TOKEN is required when WHATSAPP_DRIVER=${this.driver}`,
      );
    }

    const recipient = normalizeWhatsappNumber(input.to);
    const wablasBase = (this.env.WABLAS_BASE_URL || 'https://pati.wablas.com').replace(
      /\/$/,
      '',
    );
    const endpoint =
      this.driver === 'fonnte'
        ? 'https://api.fonnte.com/send'
        : `${wablasBase}/api/send-message`;
    const body =
      this.driver === 'fonnte'
        ? { target: recipient, message: input.message }
        : { phone: recipient, message: input.message };

    let status: NotificationStatus = 'sent';
    let providerResponse: unknown = null;

    try {
      const response = await this.fetchFn(endpoint, {
        method: 'POST',
        headers: {
          Authorization: this.env.WHATSAPP_API_TOKEN,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      providerResponse = await response.json().catch(() => ({
        status: response.status,
      }));
      const rawStatus =
        providerResponse !== null &&
        typeof providerResponse === 'object' &&
        'status' in providerResponse
          ? (providerResponse as { status?: unknown }).status
          : undefined;
      const logicalFailure =
        rawStatus === false ||
        (typeof rawStatus === 'string' &&
          ['false', 'error', 'fail', 'failed'].includes(rawStatus.trim().toLowerCase()));
      if (!response.ok || logicalFailure) {
        status = 'failed';
      }
    } catch (error) {
      status = 'failed';
      providerResponse = {
        error: error instanceof Error ? error.message.slice(0, 200) : 'Unknown error',
      };
    }

    const sanitizedResponse =
      providerResponse !== null && typeof providerResponse === 'object'
        ? {
            status: (providerResponse as { status?: unknown }).status ?? null,
            id: (providerResponse as { id?: unknown }).id ?? null,
            message:
              typeof (providerResponse as { message?: unknown }).message === 'string'
                ? (providerResponse as { message: string }).message.slice(0, 200)
                : typeof (providerResponse as { error?: unknown }).error === 'string'
                  ? (providerResponse as { error: string }).error.slice(0, 200)
                  : null,
          }
        : null;

    let logId: string | null = null;
    try {
      logId = await this.persistLog({
        orderId: input.orderId ?? null,
        channel: 'whatsapp',
        driver: this.driver,
        recipient,
        templateKey: input.templateKey ?? 'custom',
        messageBody: input.message,
        status,
        metadata: {
          ...(input.metadata ?? {}),
          providerResponse: sanitizedResponse,
        },
      });
    } catch (logErr) {
      console.error('WhatsApp notification log insert failed', {
        orderId: input.orderId ?? null,
        error: logErr instanceof Error ? logErr.message : String(logErr),
      });
    }

    return {
      driver: this.driver,
      recipient,
      status,
      logId,
    };
  }
}

export function getWhatsappAdapter(options?: {
  env?: ServerEnv;
  persistLog?: NotificationLogWriter;
  fetchFn?: typeof fetch;
}): WhatsappAdapter {
  const env = options?.env ?? getServerEnv();
  const persistLog = options?.persistLog ?? defaultPersistLog;
  const fetchFn = options?.fetchFn ?? fetch;

  if (env.WHATSAPP_DRIVER === 'mock_preview') {
    return new MockPreviewWhatsappAdapter(persistLog);
  }

  return new HttpWhatsappAdapter(
    env.WHATSAPP_DRIVER,
    env,
    persistLog,
    fetchFn,
  );
}
