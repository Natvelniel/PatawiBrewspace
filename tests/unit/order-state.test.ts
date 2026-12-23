import { describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import type { WhatsappAdapter } from '@/lib/adapters/whatsapp';
import {
  ALLOWED_TRANSITIONS,
  assertValidTransition,
  InvalidTransitionError,
  isAllowedTransition,
  OrderStateError,
  transitionOrderStatus,
  verifyCronSecret,
} from '@/lib/services/order-state';
import { ORDER_STATUSES, type OrderStatus } from '@/lib/types/domain';

function makeNoopWhatsapp(): WhatsappAdapter {
  return {
    driver: 'mock_preview',
    async send(input) {
      return {
        driver: 'mock_preview',
        recipient: input.to,
        status: 'mock_preview',
        logId: 'log-1',
      };
    },
  };
}

function makeFakeOrderSql(currentStatus: OrderStatus | null) {
  const queries: string[] = [];
  const runner = async (strings: TemplateStringsArray) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim();
    queries.push(query);
    if (query.toUpperCase().includes('FROM PUBLIC.ORDERS')) {
      if (!currentStatus) return [];
      return [
        {
          id: 'PTW-20261210-UNIT01',
          user_id: null,
          token_hash: 'abc',
          idempotency_key: 'idem-unit-1',
          customer_name: 'Budi',
          customer_wa: '6281234567890',
          shipping_method: 'self_pickup',
          shipping_address: '',
          shipping_area_code: null,
          courier_name: null,
          tracking_number: null,
          is_member_pricing: false,
          subtotal: 85000,
          shipping_cost: 0,
          discount_total: 0,
          grand_total: 85000,
          status: currentStatus,
          payment_status: 'unpaid',
          payment_provider: 'simulator',
          payment_ref: null,
          payment_url: null,
          expires_at: null,
          paid_at: null,
          note: '',
          cancel_reason: null,
          created_at: '2026-12-10T00:00:00.000Z',
          updated_at: '2026-12-10T00:00:00.000Z',
        },
      ];
    }
    return [];
  };

  const sql = Object.assign(runner, {
    array: <T,>(xs: T[]) => xs,
    async begin<T>(cb: (tx: postgres.TransactionSql) => Promise<T>) {
      return cb(sql as unknown as postgres.TransactionSql);
    },
  });

  return { sql: sql as unknown as postgres.Sql, queries };
}

describe('ALLOWED_TRANSITIONS & pure state machine', () => {
  it('defines exact allowed transitions for all 8 statuses and rejects terminal exits', () => {
    expect(ALLOWED_TRANSITIONS['Menunggu Pembayaran']).toEqual([
      'Baru',
      'Kedaluwarsa',
      'Dibatalkan',
    ]);
    expect(ALLOWED_TRANSITIONS.Baru).toEqual(['Diproses', 'Dibatalkan']);
    expect(ALLOWED_TRANSITIONS.Diproses).toEqual([
      'Siap Diambil',
      'Dikirim',
      'Dibatalkan',
    ]);
    expect(ALLOWED_TRANSITIONS['Siap Diambil']).toEqual(['Selesai']);
    expect(ALLOWED_TRANSITIONS.Dikirim).toEqual(['Selesai']);
    expect(ALLOWED_TRANSITIONS.Selesai).toEqual([]);
    expect(ALLOWED_TRANSITIONS.Dibatalkan).toEqual([]);
    expect(ALLOWED_TRANSITIONS.Kedaluwarsa).toEqual([]);

    for (const from of ORDER_STATUSES) {
      const allowed = new Set(ALLOWED_TRANSITIONS[from]);
      for (const to of ORDER_STATUSES) {
        if (allowed.has(to)) {
          expect(isAllowedTransition(from, to)).toBe(true);
          expect(() => assertValidTransition(from, to)).not.toThrow();
        } else {
          expect(isAllowedTransition(from, to)).toBe(false);
          expect(() => assertValidTransition(from, to)).toThrow(
            InvalidTransitionError,
          );
        }
      }
    }
  });

  it('throws InvalidTransitionError (409) on backward or terminal jumps like Selesai -> Baru and Kedaluwarsa -> Baru', async () => {
    const selesaiMock = makeFakeOrderSql('Selesai');
    await expect(
      transitionOrderStatus(
        {
          orderId: 'PTW-20261210-UNIT01',
          toStatus: 'Baru',
        },
        { sql: selesaiMock.sql, whatsappAdapter: makeNoopWhatsapp() },
      ),
    ).rejects.toMatchObject({
      name: 'InvalidTransitionError',
      statusCode: 409,
    });
    expect(selesaiMock.queries.some((q) => q.includes('FOR UPDATE'))).toBe(true);

    const kedaluwarsaMock = makeFakeOrderSql('Kedaluwarsa');
    await expect(
      transitionOrderStatus(
        {
          orderId: 'PTW-20261210-UNIT01',
          toStatus: 'Baru',
        },
        { sql: kedaluwarsaMock.sql, whatsappAdapter: makeNoopWhatsapp() },
      ),
    ).rejects.toBeInstanceOf(InvalidTransitionError);
  });

  it('throws 404 when order does not exist and 400 when Dikirim or Dibatalkan lacks required fields', async () => {
    const missingMock = makeFakeOrderSql(null);
    await expect(
      transitionOrderStatus(
        {
          orderId: 'PTW-MISSING-001',
          toStatus: 'Diproses',
        },
        { sql: missingMock.sql, whatsappAdapter: makeNoopWhatsapp() },
      ),
    ).rejects.toMatchObject({
      statusCode: 404,
    });

    const diprosesMock = makeFakeOrderSql('Diproses');
    await expect(
      transitionOrderStatus(
        {
          orderId: 'PTW-20261210-UNIT01',
          toStatus: 'Dikirim',
          courierName: 'JNE',
          trackingNumber: '   ',
        },
        { sql: diprosesMock.sql, whatsappAdapter: makeNoopWhatsapp() },
      ),
    ).rejects.toBeInstanceOf(OrderStateError);

    await expect(
      transitionOrderStatus(
        {
          orderId: 'PTW-20261210-UNIT01',
          toStatus: 'Dibatalkan',
          cancelReason: '',
        },
        { sql: diprosesMock.sql, whatsappAdapter: makeNoopWhatsapp() },
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('verifyCronSecret', () => {
  const secret = 'cron-secret-value-at-least-32-chars-long';

  it('accepts matching Bearer or x-cron-secret header and rejects invalid/empty secrets', () => {
    expect(
      verifyCronSecret(
        new Headers({ authorization: `Bearer ${secret}` }),
        secret,
      ),
    ).toBe(true);

    expect(
      verifyCronSecret(
        new Headers({ 'x-cron-secret': secret }),
        secret,
      ),
    ).toBe(true);

    expect(
      verifyCronSecret(new Headers({ authorization: 'Bearer wrong' }), secret),
    ).toBe(false);

    expect(verifyCronSecret(new Headers(), secret)).toBe(false);
    expect(
      verifyCronSecret(new Headers({ 'x-cron-secret': '' }), ''),
    ).toBe(false);
  });
});
