import { describe, expect, it, vi } from 'vitest';
import { getPaymentAdapter } from '@/lib/adapters/payment';
import type { ServerEnv } from '@/lib/config/env';
import { buildBrewSpaceOrderSteps } from '@/lib/services/order-state';
import { computeShippingFromConfig } from '@/lib/services/shipping';
import { computeVoucherDiscount } from '@/lib/services/vouchers';

const MIDTRANS_PROD_ENV: ServerEnv = {
  APP_ENV: 'production',
  APP_BASE_URL: 'https://patawi.id',
  NEXT_PUBLIC_SUPABASE_URL: 'https://proj.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
  DATABASE_URL: 'postgresql://user:pass@host:6543/postgres',
  PAYMENT_DRIVER: 'midtrans',
  MIDTRANS_SERVER_KEY: 'Mid-server-prod-key',
  NEXT_PUBLIC_MIDTRANS_CLIENT_KEY: 'Mid-client-prod-key',
  MIDTRANS_IS_PRODUCTION: true,
  WHATSAPP_DRIVER: 'fonnte',
  WHATSAPP_API_TOKEN: 'fonnte-token',
  RATE_LIMIT_DRIVER: 'upstash',
  UPSTASH_REDIS_REST_URL: 'https://upstash.example.com',
  UPSTASH_REDIS_REST_TOKEN: 'upstash-token',
  TURNSTILE_ENABLED: true,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'site-key',
  TURNSTILE_SECRET_KEY: 'secret-key',
  CRON_SECRET: 'a'.repeat(64),
};

describe('BrewSpace vouchers & discounts', () => {
  it('computes nominal and percentage discounts and enforces minSpend / expiry / maxUses', () => {
    const now = new Date('2026-12-16T10:00:00Z');
    expect(
      computeVoucherDiscount(
        {
          discountType: 'nominal',
          discountAmount: 20000,
          percentValue: null,
          minSpend: 80000,
          isActive: true,
          maxUses: null,
          usedCount: 0,
          expiresAt: null,
        },
        120000,
        now,
      ),
    ).toEqual({ valid: true, discountAmount: 20000 });

    expect(
      computeVoucherDiscount(
        {
          discountType: 'percent',
          discountAmount: 0,
          percentValue: 20,
          minSpend: 50000,
          isActive: true,
          maxUses: 10,
          usedCount: 3,
          expiresAt: '2026-12-20T00:00:00Z',
        },
        100000,
        now,
      ),
    ).toEqual({ valid: true, discountAmount: 20000 });

    const tooLow = computeVoucherDiscount(
      {
        discountType: 'nominal',
        discountAmount: 20000,
        percentValue: null,
        minSpend: 80000,
        isActive: true,
        maxUses: null,
        usedCount: 0,
        expiresAt: null,
      },
      50000,
      now,
    );
    expect(tooLow.valid).toBe(false);

    const exhausted = computeVoucherDiscount(
      {
        discountType: 'nominal',
        discountAmount: 10000,
        percentValue: null,
        minSpend: 0,
        isActive: true,
        maxUses: 5,
        usedCount: 5,
        expiresAt: null,
      },
      100000,
      now,
    );
    expect(exhausted.valid).toBe(false);

    const expired = computeVoucherDiscount(
      {
        discountType: 'nominal',
        discountAmount: 10000,
        percentValue: null,
        minSpend: 0,
        isActive: true,
        maxUses: null,
        usedCount: 0,
        expiresAt: '2026-12-15T00:00:00Z',
      },
      100000,
      now,
    );
    expect(expired.valid).toBe(false);
  });
});

describe('BrewSpace shipping presets & order 6-step timeline', () => {
  it('applies DB-configured courier preset rates authoritatively and fails closed when config is missing', () => {
    const dbConfig = {
      methods: {
        self_pickup: { enabled: true, label: 'Pick Up di Outlet', flat_fee: 0 },
        in_house: { enabled: true, label: 'Kurir In-House', flat_fee: 15000, areas: ['Purwokerto'] },
        expedition: { enabled: true, label: 'Ekspedisi', rate_per_kg: 22000 },
      },
      couriers: {
        gosend: { enabled: true, label: 'Kurir In-House (Area Purwokerto)', flat_fee: 15000 },
        jne_reg: { enabled: true, label: 'JNE Regular / SiCepat', flat_fee: 22000 },
        jne_yes: { enabled: true, label: 'JNE YES (Next Day)', flat_fee: 35000 },
        pickup: { enabled: true, label: 'Pick Up di Outlet (Purwokerto)', flat_fee: 0 },
      },
    };

    const quote = computeShippingFromConfig(dbConfig, 560, 'in_house', 'purwokerto', 'gosend');
    expect(quote.shippingCost).toBe(15000);
    expect(quote.label).toContain('Kurir In-House');
    expect(() => computeShippingFromConfig(dbConfig, 560, 'in_house', '', 'gosend')).toThrow(
      /Kota \/ Kecamatan pengantaran wajib diisi/,
    );
    expect(() => computeShippingFromConfig(null, 560, 'in_house', 'purwokerto', 'gosend')).toThrow(
      /Konfigurasi pengiriman tidak tersedia/,
    );
  });

  it('maps order DB statuses and handover/pickup flags to 6-step timeline', () => {
    const unpaid = buildBrewSpaceOrderSteps({
      status: 'Menunggu Pembayaran',
      paymentStatus: 'unpaid',
      fulfillmentType: 'delivery',
      courierService: 'gosend',
      readyForDelivery: false,
      pickedUpAt: null,
      deliveredAt: null,
      paidAt: null,
      createdAt: '2026-12-16T05:00:00Z',
    });
    expect(unpaid).toHaveLength(6);
    expect(unpaid[0].status).toBe('current');

    const handedOver = buildBrewSpaceOrderSteps({
      status: 'Dikirim',
      paymentStatus: 'paid',
      fulfillmentType: 'delivery',
      courierService: 'gosend',
      readyForDelivery: true,
      pickedUpAt: null,
      deliveredAt: null,
      paidAt: '2026-12-16T05:05:00Z',
      createdAt: '2026-12-16T05:00:00Z',
    });
    expect(handedOver[2].status).toBe('completed');
    expect(handedOver[3].status).toBe('current');

    const pickedUp = buildBrewSpaceOrderSteps({
      status: 'Dikirim',
      paymentStatus: 'paid',
      fulfillmentType: 'delivery',
      courierService: 'gosend',
      readyForDelivery: true,
      pickedUpAt: '2026-12-16T05:20:00Z',
      deliveredAt: null,
      paidAt: '2026-12-16T05:05:00Z',
      createdAt: '2026-12-16T05:00:00Z',
    });
    expect(pickedUp[4].status).toBe('current');

    const completed = buildBrewSpaceOrderSteps({
      status: 'Selesai',
      paymentStatus: 'paid',
      fulfillmentType: 'delivery',
      courierService: 'gosend',
      readyForDelivery: true,
      pickedUpAt: '2026-12-16T05:20:00Z',
      deliveredAt: '2026-12-16T05:40:00Z',
      paidAt: '2026-12-16T05:05:00Z',
      createdAt: '2026-12-16T05:00:00Z',
    });
    expect(completed.every((s) => s.status === 'completed')).toBe(true);
  });
});

describe('Midtrans Core API QRIS adapter', () => {
  it('calls /v2/charge with payment_type qris and returns qrString', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe('https://api.midtrans.com/v2/charge');
      const parsedBody = JSON.parse(String(init?.body ?? '{}'));
      expect(parsedBody.payment_type).toBe('qris');
      expect(parsedBody.transaction_details.order_id).toBe('PTW-QRIS-1');

      return new Response(
        JSON.stringify({
          transaction_id: 'tx-qris-123',
          qr_string: '000201010212...QRIS_PAYLOAD',
          actions: [
            { name: 'generate-qr-code', url: 'https://api.midtrans.com/qr/123.png' },
          ],
        }),
        { status: 200 },
      );
    });

    const adapter = getPaymentAdapter(
      MIDTRANS_PROD_ENV,
      fetchMock as unknown as typeof fetch,
    );
    const res = await adapter.createPayment({
      orderId: 'PTW-QRIS-1',
      amount: 190000,
      customerName: 'Budi',
      customerWa: '6281234567890',
      orderAccessToken: 'tok-xyz',
      paymentChannel: 'qris',
    });

    expect(res.provider).toBe('midtrans');
    expect(res.paymentRef).toBe('tx-qris-123');
    expect(res.qrString).toBe('000201010212...QRIS_PAYLOAD');
    expect(res.paymentUrl).toBe('https://api.midtrans.com/qr/123.png');
  });
});
