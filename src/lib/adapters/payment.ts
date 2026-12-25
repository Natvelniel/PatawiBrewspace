import crypto from 'node:crypto';
import { z } from 'zod';
import {
  getServerEnv,
  type PaymentDriver,
  type ServerEnv,
} from '@/lib/config/env';

export class PaymentSignatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentSignatureError';
  }
}

export class PaymentAdapterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentAdapterError';
  }
}

export interface CreatePaymentInput {
  orderId: string;
  amount: number;
  customerName: string;
  customerWa: string;
  orderAccessToken: string;
  paymentChannel?: 'qris' | 'snap';
  expiryMinutes?: number;
  items?: Array<{
    id: string;
    name: string;
    price: number;
    quantity: number;
  }>;
}

export interface CreatePaymentResult {
  provider: PaymentDriver;
  paymentRef: string;
  paymentUrl: string;
  snapToken?: string;
  qrString?: string;
}

export type WebhookPaymentOutcome =
  | 'paid'
  | 'expired'
  | 'failed'
  | 'pending'
  | 'refunded'
  | 'partial_refunded'
  | 'challenged';

export interface VerifiedWebhookEvent {
  eventId: string;
  orderId: string;
  provider: string;
  eventType: string;
  outcome: WebhookPaymentOutcome;
  grossAmount?: number;
  rawPayload: Record<string, unknown>;
}

export interface PaymentAdapter {
  readonly driver: PaymentDriver;
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  verifyWebhook(
    payload: unknown,
    headers?: Headers | Record<string, string | undefined>,
  ): VerifiedWebhookEvent;
}

export interface SimulatorWebhookPayload {
  eventId: string;
  orderId: string;
  status: 'paid' | 'expired' | 'failed';
  amount: number;
}

const simulatorWebhookSchema = z.object({
  eventId: z.string().trim().min(1),
  orderId: z.string().trim().min(1),
  status: z.enum(['paid', 'expired', 'failed']),
  amount: z.number().int().nonnegative(),
  signature: z.string().trim().min(1).optional(),
});

const midtransWebhookSchema = z.object({
  transaction_id: z.string().optional(),
  order_id: z.string().min(1),
  status_code: z.string().min(1),
  gross_amount: z.string().min(1),
  transaction_status: z.string().min(1),
  fraud_status: z.string().optional(),
  signature_key: z.string().min(1),
});

function readHeader(
  headers: Headers | Record<string, string | undefined> | undefined,
  name: string,
): string | undefined {
  if (!headers) return undefined;
  if (typeof Headers !== 'undefined' && headers instanceof Headers) {
    return headers.get(name) ?? undefined;
  }
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return value;
    }
  }
  return undefined;
}

function timingSafeEqualHex(expectedHex: string, actualHex: string): boolean {
  const a = Buffer.from(expectedHex.toLowerCase(), 'utf8');
  const b = Buffer.from(actualHex.toLowerCase(), 'utf8');
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function timingSafeEqualText(expected: string, actual: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export function signSimulatorWebhook(
  payload: SimulatorWebhookPayload,
  secret: string,
): string {
  if (!secret) {
    throw new PaymentAdapterError(
      'CRON_SECRET is required to sign simulator webhooks',
    );
  }
  const canonical = `${payload.eventId}:${payload.orderId}:${payload.status}:${payload.amount}`;
  return crypto.createHmac('sha256', secret).update(canonical).digest('hex');
}

export function verifySimulatorWebhook(
  payload: SimulatorWebhookPayload & { signature: string },
  secret: string,
): boolean {
  if (!secret || !payload.signature) {
    return false;
  }
  const expected = signSimulatorWebhook(payload, secret);
  return timingSafeEqualHex(expected, payload.signature);
}

class SimulatorPaymentAdapter implements PaymentAdapter {
  readonly driver = 'simulator' as const;

  constructor(private readonly env: ServerEnv) {}

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const baseUrl = this.env.APP_BASE_URL.replace(/\/$/, '');
    const paymentUrl = `${baseUrl}/orders/${encodeURIComponent(input.orderId)}?token=${encodeURIComponent(input.orderAccessToken)}`;
    return {
      provider: this.driver,
      paymentRef: `SIM-${input.orderId}`,
      paymentUrl,
      qrString: `00020101021226620014ID.CO.BCA.WWW01189360001400000882910209${input.orderId}520454995303360540${input.amount}5802ID5913PATAWI COFFEE6010PURWOKERTO6304`,
    };
  }

  verifyWebhook(
    payload: unknown,
    headers?: Headers | Record<string, string | undefined>,
  ): VerifiedWebhookEvent {
    const parsed = simulatorWebhookSchema.safeParse(payload);
    if (!parsed.success) {
      throw new PaymentSignatureError('Invalid simulator webhook payload');
    }

    const signature =
      parsed.data.signature ?? readHeader(headers, 'x-simulator-signature');
    if (
      !signature ||
      !verifySimulatorWebhook(
        { ...parsed.data, signature },
        this.env.CRON_SECRET,
      )
    ) {
      throw new PaymentSignatureError('Invalid simulator webhook signature');
    }

    return {
      eventId: parsed.data.eventId,
      orderId: parsed.data.orderId,
      provider: this.driver,
      eventType: `simulator.${parsed.data.status}`,
      outcome: parsed.data.status,
      grossAmount: parsed.data.amount,
      rawPayload: (payload as Record<string, unknown>) ?? {},
    };
  }
}

class MidtransPaymentAdapter implements PaymentAdapter {
  readonly driver: 'midtrans' | 'midtrans_sandbox';

  constructor(
    private readonly env: ServerEnv,
    private readonly fetchFn: typeof fetch,
  ) {
    this.driver =
      env.PAYMENT_DRIVER === 'midtrans' ? 'midtrans' : 'midtrans_sandbox';
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    if (!this.env.MIDTRANS_SERVER_KEY) {
      throw new PaymentAdapterError(
        'MIDTRANS_SERVER_KEY is required for Midtrans payment driver',
      );
    }

    const isProd =
      this.driver === 'midtrans' && this.env.MIDTRANS_IS_PRODUCTION;
    const auth = Buffer.from(`${this.env.MIDTRANS_SERVER_KEY}:`).toString(
      'base64',
    );
    const baseUrl = this.env.APP_BASE_URL.replace(/\/$/, '');
    const finishUrl = `${baseUrl}/orders/${encodeURIComponent(input.orderId)}?token=${encodeURIComponent(input.orderAccessToken)}`;

    // Core API direct QRIS charge when paymentChannel === 'qris'.
    if (input.paymentChannel === 'qris') {
      const chargeEndpoint = isProd
        ? 'https://api.midtrans.com/v2/charge'
        : 'https://api.sandbox.midtrans.com/v2/charge';

      const response = await this.fetchFn(chargeEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          payment_type: 'qris',
          transaction_details: {
            order_id: input.orderId,
            gross_amount: input.amount,
          },
          qris: { acquirer: 'gopay' },
          ...(input.expiryMinutes && input.expiryMinutes > 0
            ? {
                custom_expiry: {
                  expiry_duration: Math.max(1, Math.round(input.expiryMinutes)),
                  unit: 'minute',
                },
              }
            : {}),
          customer_details: {
            first_name: input.customerName,
            phone: input.customerWa,
          },
          item_details: input.items,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new PaymentAdapterError(
          `Midtrans QRIS charge failed (${response.status}): ${errorText}`,
        );
      }

      const data = (await response.json()) as {
        status_code?: string;
        status_message?: string;
        transaction_id?: string;
        qr_string?: string;
        actions?: Array<{ name?: string; url?: string }>;
      };

      // Midtrans Core API can return HTTP 200 with a non-201 business status_code.
      if (data.status_code && data.status_code !== '201' && data.status_code !== '200') {
        throw new PaymentAdapterError(
          `Midtrans QRIS charge rejected (${data.status_code}): ${data.status_message ?? 'Unknown error'}`,
        );
      }

      if (!data.qr_string || !data.qr_string.trim()) {
        throw new PaymentAdapterError(
          'Midtrans QRIS charge did not return a valid qr_string',
        );
      }

      const qrUrl =
        data.actions?.find((a) => a.name === 'generate-qr-code')?.url ??
        finishUrl;

      return {
        provider: this.driver,
        paymentRef: data.transaction_id ?? input.orderId,
        paymentUrl: qrUrl,
        qrString: data.qr_string,
      };
    }

    const endpoint = isProd
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

    const response = await this.fetchFn(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: input.orderId,
          gross_amount: input.amount,
        },
        customer_details: {
          first_name: input.customerName,
          phone: input.customerWa,
        },
        item_details: input.items,
        callbacks: {
          finish: finishUrl,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new PaymentAdapterError(
        `Midtrans Snap request failed (${response.status}): ${errorText}`,
      );
    }

    const data = (await response.json()) as {
      token?: string;
      redirect_url?: string;
    };
    if (!data.token || !data.redirect_url) {
      throw new PaymentAdapterError('Midtrans Snap response missing token/URL');
    }

    return {
      provider: this.driver,
      paymentRef: data.token,
      paymentUrl: data.redirect_url,
      snapToken: data.token,
    };
  }

  verifyWebhook(payload: unknown): VerifiedWebhookEvent {
    if (!this.env.MIDTRANS_SERVER_KEY) {
      throw new PaymentAdapterError(
        'MIDTRANS_SERVER_KEY is required to verify Midtrans webhooks',
      );
    }

    const parsed = midtransWebhookSchema.safeParse(payload);
    if (!parsed.success) {
      throw new PaymentSignatureError('Invalid Midtrans webhook payload');
    }

    const {
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmountRaw,
      transaction_status: txStatus,
      fraud_status: fraudStatus,
      signature_key: signatureKey,
      transaction_id: transactionId,
    } = parsed.data;

    const expected = crypto
      .createHash('sha512')
      .update(
        `${orderId}${statusCode}${grossAmountRaw}${this.env.MIDTRANS_SERVER_KEY}`,
      )
      .digest('hex');

    if (!timingSafeEqualHex(expected, signatureKey)) {
      throw new PaymentSignatureError('Invalid Midtrans webhook signature');
    }

    const outcome = mapMidtransStatus(txStatus, fraudStatus);
    const eventId = transactionId
      ? `midtrans:${transactionId}:${txStatus}`
      : `midtrans:${orderId}:${statusCode}:${txStatus}`;
    const parsedAmount = Number.parseFloat(grossAmountRaw);

    return {
      eventId,
      orderId,
      provider: this.driver,
      eventType: `midtrans.${txStatus}`,
      outcome,
      grossAmount: Number.isFinite(parsedAmount)
        ? Math.round(parsedAmount)
        : undefined,
      rawPayload: (payload as Record<string, unknown>) ?? {},
    };
  }
}

function mapMidtransStatus(
  transactionStatus: string,
  fraudStatus?: string,
): WebhookPaymentOutcome {
  if (transactionStatus === 'settlement') {
    return 'paid';
  }
  if (transactionStatus === 'capture') {
    if (fraudStatus === 'challenge') return 'challenged';
    if (fraudStatus === 'deny') return 'failed';
    return 'paid';
  }
  if (transactionStatus === 'expire') {
    return 'expired';
  }
  if (
    transactionStatus === 'cancel' ||
    transactionStatus === 'deny' ||
    transactionStatus === 'failure'
  ) {
    return 'failed';
  }
  if (transactionStatus === 'partial_refund') {
    return 'partial_refunded';
  }
  if (transactionStatus === 'refund') {
    return 'refunded';
  }
  return 'pending';
}

class XenditPaymentAdapter implements PaymentAdapter {
  readonly driver = 'xendit' as const;

  constructor(private readonly env: ServerEnv) {}

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    if (!process.env.XENDIT_SECRET_KEY) {
      throw new PaymentAdapterError(
        'XENDIT_SECRET_KEY is not configured for Xendit payment driver',
      );
    }
    const baseUrl = this.env.APP_BASE_URL.replace(/\/$/, '');
    return {
      provider: this.driver,
      paymentRef: `XEN-${input.orderId}`,
      paymentUrl: `${baseUrl}/orders/${encodeURIComponent(input.orderId)}?token=${encodeURIComponent(input.orderAccessToken)}`,
    };
  }

  verifyWebhook(
    payload: unknown,
    headers?: Headers | Record<string, string | undefined>,
  ): VerifiedWebhookEvent {
    const expectedToken = process.env.XENDIT_WEBHOOK_TOKEN ?? '';
    const actualToken = readHeader(headers, 'x-callback-token') ?? '';
    if (!expectedToken || !actualToken) {
      throw new PaymentSignatureError('Missing Xendit callback token');
    }
    if (!timingSafeEqualText(expectedToken, actualToken)) {
      throw new PaymentSignatureError('Invalid Xendit callback token');
    }

    const record = (payload ?? {}) as Record<string, unknown>;
    const orderId = String(record.external_id ?? '');
    const status = String(record.status ?? '').toUpperCase();
    const eventId = String(
      record.id ?? `xendit:${orderId}:${status || 'unknown'}`,
    );
    if (!orderId) {
      throw new PaymentSignatureError('Invalid Xendit webhook payload');
    }

    const outcome: WebhookPaymentOutcome =
      status === 'PAID' || status === 'SETTLED'
        ? 'paid'
        : status === 'EXPIRED'
          ? 'expired'
          : status === 'FAILED' || status === 'CANCELLED'
            ? 'failed'
            : status === 'REFUNDED'
              ? 'refunded'
              : 'pending';

    const rawAmount = record.paid_amount ?? record.amount;
    const parsedAmount =
      typeof rawAmount === 'number'
        ? rawAmount
        : typeof rawAmount === 'string'
          ? Number.parseFloat(rawAmount)
          : Number.NaN;

    return {
      eventId,
      orderId,
      provider: this.driver,
      eventType: `xendit.${status.toLowerCase()}`,
      outcome,
      grossAmount: Number.isFinite(parsedAmount)
        ? Math.round(parsedAmount)
        : undefined,
      rawPayload: record,
    };
  }
}

export function getPaymentAdapter(
  envOverride?: ServerEnv,
  fetchFn: typeof fetch = fetch,
): PaymentAdapter {
  const env = envOverride ?? getServerEnv();

  if (env.PAYMENT_DRIVER === 'simulator') {
    if (env.APP_ENV === 'production') {
      throw new PaymentAdapterError(
        'PAYMENT_DRIVER=simulator is forbidden when APP_ENV=production',
      );
    }
    return new SimulatorPaymentAdapter(env);
  }

  if (
    env.PAYMENT_DRIVER === 'midtrans' ||
    env.PAYMENT_DRIVER === 'midtrans_sandbox'
  ) {
    return new MidtransPaymentAdapter(env, fetchFn);
  }

  return new XenditPaymentAdapter(env);
}
