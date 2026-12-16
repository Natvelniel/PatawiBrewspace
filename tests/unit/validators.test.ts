import { afterEach, describe, expect, it } from 'vitest';
import {
  GRIND_PROFILES,
  MEMBER_STATUSES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  SHIPPING_METHODS,
  STOCK_ADJUST_REASONS,
  USER_ROLES,
} from '@/lib/types/domain';
import {
  cursorPaginationSchema,
  normalizeWhatsappNumber,
  safeImageUrlSchema,
  whatsappNumberSchema,
} from '@/lib/validators/common';
import {
  checkoutInputSchema,
  memberRequestInputSchema,
  orderLookupInputSchema,
  shippingQuoteInputSchema,
} from '@/lib/validators/checkout';
import {
  memberApprovalSchema,
  orderStatusUpdateSchema,
  productUpsertSchema,
  shippingConfigUpdateSchema,
  stockAdjustSchema,
  storeSettingsUpdateSchema,
} from '@/lib/validators/admin';

const VALID_VARIANT_ID = '11111111-1111-4111-8111-000000000001';

describe('domain constants', () => {
  it('exports canonical enums matching the database schema', () => {
    expect(GRIND_PROFILES).toEqual([
      'Biji Utuh',
      'Giling Kasar',
      'Giling Medium',
      'Giling Halus',
    ]);
    expect(ORDER_STATUSES).toContain('Menunggu Pembayaran');
    expect(ORDER_STATUSES).toContain('Kedaluwarsa');
    expect(PAYMENT_STATUSES).toEqual([
      'unpaid',
      'paid',
      'expired',
      'failed',
      'refunded',
    ]);
    expect(MEMBER_STATUSES).toEqual(['none', 'pending', 'active', 'suspended']);
    expect(USER_ROLES).toEqual(['customer', 'admin', 'owner', 'delivery']);
    expect(SHIPPING_METHODS).toEqual(['self_pickup', 'in_house', 'expedition']);
    expect(STOCK_ADJUST_REASONS).toContain('admin_adjust');
    expect(STOCK_ADJUST_REASONS).toContain('order_reserve');
  });
});

describe('normalizeWhatsappNumber & whatsappNumberSchema', () => {
  it('normalizes 10-digit and 12-digit 08 numbers and +62 formatted numbers', () => {
    expect(normalizeWhatsappNumber('0812345678')).toBe('62812345678');
    expect(normalizeWhatsappNumber('081234567890')).toBe('6281234567890');
    expect(normalizeWhatsappNumber('+62 812-3456-7890')).toBe('6281234567890');
    expect(normalizeWhatsappNumber('(0812) 3456-7890')).toBe('6281234567890');
    expect(normalizeWhatsappNumber('62812345678901234')).toBe('62812345678901234');
  });

  it('rejects malformed or out-of-range numbers', () => {
    expect(() => normalizeWhatsappNumber('0------')).toThrow();
    expect(() => normalizeWhatsappNumber('12345')).toThrow();
    expect(() => normalizeWhatsappNumber('+62812')).toThrow();
    expect(() => normalizeWhatsappNumber('07123456789')).toThrow();
    expect(() => normalizeWhatsappNumber('08123456789012345')).toThrow();

    expect(whatsappNumberSchema.safeParse('0------').success).toBe(false);
    expect(whatsappNumberSchema.safeParse('12345').success).toBe(false);
    const ok = whatsappNumberSchema.safeParse('+62 812-3456-7890');
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data).toBe('6281234567890');
    }
  });
});

describe('safeImageUrlSchema', () => {
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  afterEach(() => {
    if (originalSupabaseUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    }
  });

  it('accepts safe local /img paths and HTTPS Supabase Storage URLs', () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    expect(safeImageUrlSchema.safeParse('/img/fijne.svg').success).toBe(true);
    expect(safeImageUrlSchema.safeParse('/assets/da276.png').success).toBe(true);
    expect(safeImageUrlSchema.safeParse('/img/roast/mazzel_200.png').success).toBe(
      true,
    );
    expect(
      safeImageUrlSchema.safeParse(
        'https://abcdefproj.supabase.co/storage/v1/object/public/products/fijne.webp',
      ).success,
    ).toBe(true);
  });

  it('restricts Supabase Storage URLs to configured host when NEXT_PUBLIC_SUPABASE_URL is set', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://patawi-own.supabase.co';
    expect(
      safeImageUrlSchema.safeParse(
        'https://patawi-own.supabase.co/storage/v1/object/public/products/fijne.webp',
      ).success,
    ).toBe(true);
    expect(
      safeImageUrlSchema.safeParse(
        'https://other-tenant.supabase.co/storage/v1/object/public/products/fijne.webp',
      ).success,
    ).toBe(false);
  });

  it('rejects traversal, javascript URIs, plain HTTP, and untrusted hosts', () => {
    const invalidUrls = [
      '../etc/passwd',
      '/img/../etc/passwd',
      '/img/fijne.png?x=1',
      '/img/fijne.png#hash',
      '/img\\fijne.png',
      '//evil.com/img/fijne.png',
      'javascript:alert(1)',
      'http://abcdefproj.supabase.co/storage/v1/object/public/products/a.png',
      'https://evil.com/storage/v1/object/public/products/a.png',
      'https://abcdefproj.supabase.co/rest/v1/orders',
      'data:image/png;base64,AAAA',
    ];

    for (const url of invalidUrls) {
      expect(safeImageUrlSchema.safeParse(url).success, `expected ${url} to fail`).toBe(
        false,
      );
    }
  });
});

describe('checkout & shipping validators', () => {
  it('validates multi-grind checkout payload and normalizes customerWa', () => {
    const parsed = checkoutInputSchema.safeParse({
      customerName: 'Budi Santoso',
      customerWa: '0812-3456-7890',
      shippingMethod: 'in_house',
      shippingAddress: 'Jl. Overste Isdiman No. 12 Purwokerto',
      shippingAreaCode: '53114',
      items: [
        { variantId: VALID_VARIANT_ID, grindProfile: 'Biji Utuh', qty: 1 },
        { variantId: VALID_VARIANT_ID, grindProfile: 'Giling Halus', qty: 2 },
      ],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.customerWa).toBe('6281234567890');
      expect(parsed.data.items).toHaveLength(2);
    }
  });

  it('requires shippingAddress for delivery methods but allows empty for self_pickup', () => {
    const deliveryMissing = checkoutInputSchema.safeParse({
      customerName: 'Budi',
      customerWa: '081234567890',
      shippingMethod: 'expedition',
      shippingAddress: '',
      items: [{ variantId: VALID_VARIANT_ID, grindProfile: 'Biji Utuh', qty: 1 }],
    });
    expect(deliveryMissing.success).toBe(false);

    const selfPickup = checkoutInputSchema.safeParse({
      customerName: 'Budi',
      customerWa: '081234567890',
      shippingMethod: 'self_pickup',
      shippingAddress: '',
      items: [{ variantId: VALID_VARIANT_ID, grindProfile: 'Biji Utuh', qty: 1 }],
    });
    expect(selfPickup.success).toBe(true);
  });

  it('enforces qty bounds (1..100) and non-empty items', () => {
    expect(
      shippingQuoteInputSchema.safeParse({
        items: [],
        shippingMethod: 'self_pickup',
      }).success,
    ).toBe(false);

    expect(
      checkoutInputSchema.safeParse({
        customerName: 'Budi',
        customerWa: '081234567890',
        shippingMethod: 'self_pickup',
        items: [{ variantId: VALID_VARIANT_ID, grindProfile: 'Biji Utuh', qty: 101 }],
      }).success,
    ).toBe(false);
  });

  it('validates order lookup and member request payloads', () => {
    expect(
      orderLookupInputSchema.safeParse({
        orderId: 'PTW-20261210-000001',
        token: 'secret-token-1234',
      }).success,
    ).toBe(true);

    const memberReq = memberRequestInputSchema.safeParse({
      phoneWa: '081234567890',
      businessName: 'Kedai Kopi Senja',
    });
    expect(memberReq.success).toBe(true);
    if (memberReq.success) {
      expect(memberReq.data.phoneWa).toBe('6281234567890');
    }
  });
});

describe('admin validators', () => {
  const baseProductPayload = {
    id: 'fijne-arabica',
    categoryId: 'arabica',
    roastId: 'medium',
    name: 'Fijne Arabica',
    description: 'Single origin Jawa Tengah.',
    tastingNotes: 'Karamel, aprikot',
    imageUrl: '/img/fijne.svg',
    isActive: true,
    version: 1,
    variants: [
      {
        id: VALID_VARIANT_ID,
        sku: 'PTW-FIJ-200',
        sizeGrams: 200,
        weightGrams: 240,
        priceRegular: 85000,
        priceMember: 72000,
        isActive: true,
        version: 1,
      },
    ],
  };

  it('accepts valid productUpsertSchema without stock', () => {
    expect(productUpsertSchema.safeParse(baseProductPayload).success).toBe(true);
  });

  it('rejects any stock field on product or variant in productUpsertSchema', () => {
    const withProductStock = { ...baseProductPayload, stock: 99 };
    expect(productUpsertSchema.safeParse(withProductStock).success).toBe(false);

    const withVariantStock = {
      ...baseProductPayload,
      variants: [{ ...baseProductPayload.variants[0], stock: 50 }],
    };
    expect(productUpsertSchema.safeParse(withVariantStock).success).toBe(false);
  });

  it('rejects priceMember > priceRegular and weightGrams < sizeGrams', () => {
    const badPrice = {
      ...baseProductPayload,
      variants: [
        {
          ...baseProductPayload.variants[0],
          priceRegular: 80000,
          priceMember: 85000,
        },
      ],
    };
    expect(productUpsertSchema.safeParse(badPrice).success).toBe(false);

    const badWeight = {
      ...baseProductPayload,
      variants: [
        {
          ...baseProductPayload.variants[0],
          sizeGrams: 500,
          weightGrams: 400,
        },
      ],
    };
    expect(productUpsertSchema.safeParse(badWeight).success).toBe(false);
  });

  it('enforces delta != 0 and required note on stockAdjustSchema', () => {
    expect(
      stockAdjustSchema.safeParse({
        delta: -3,
        reason: 'admin_adjust',
        note: 'Barang rusak kemasan',
      }).success,
    ).toBe(true);

    expect(
      stockAdjustSchema.safeParse({
        delta: 0,
        reason: 'admin_adjust',
        note: 'No-op',
      }).success,
    ).toBe(false);

    expect(
      stockAdjustSchema.safeParse({
        delta: 5,
        reason: 'admin_adjust',
        note: '   ',
      }).success,
    ).toBe(false);
  });

  it('requires courierName + trackingNumber for Dikirim and cancelReason for Dibatalkan', () => {
    expect(
      orderStatusUpdateSchema.safeParse({ status: 'Dikirim' }).success,
    ).toBe(false);
    expect(
      orderStatusUpdateSchema.safeParse({
        status: 'Dikirim',
        courierName: 'JNE',
      }).success,
    ).toBe(false);
    expect(
      orderStatusUpdateSchema.safeParse({
        status: 'Dikirim',
        courierName: 'JNE',
        trackingNumber: 'JNE123456',
      }).success,
    ).toBe(true);

    expect(
      orderStatusUpdateSchema.safeParse({ status: 'Dibatalkan' }).success,
    ).toBe(false);
    expect(
      orderStatusUpdateSchema.safeParse({
        status: 'Dibatalkan',
        cancelReason: 'Permintaan pembeli',
      }).success,
    ).toBe(true);

    expect(
      memberApprovalSchema.safeParse({ memberStatus: 'active' }).success,
    ).toBe(true);
  });

  it('rejects duplicate sizeGrams or duplicate sku in productUpsertSchema and validates settings & cursor', () => {
    const dupSize = {
      ...baseProductPayload,
      variants: [
        baseProductPayload.variants[0],
        {
          ...baseProductPayload.variants[0],
          id: '11111111-1111-4111-8111-000000000002',
          sku: 'PTW-FIJ-200-B',
        },
      ],
    };
    expect(productUpsertSchema.safeParse(dupSize).success).toBe(false);

    const dupSku = {
      ...baseProductPayload,
      variants: [
        baseProductPayload.variants[0],
        {
          ...baseProductPayload.variants[0],
          id: '11111111-1111-4111-8111-000000000002',
          sizeGrams: 500,
          weightGrams: 560,
        },
      ],
    };
    expect(productUpsertSchema.safeParse(dupSku).success).toBe(false);

    expect(cursorPaginationSchema.parse({ limit: '50' })).toEqual({
      limit: 50,
    });
    expect(storeSettingsUpdateSchema.safeParse({}).success).toBe(false);
    expect(
      storeSettingsUpdateSchema.safeParse({
        storeStatus: { is_open: false, closed_message: 'Sedang sangrai' },
      }).success,
    ).toBe(true);

    const validShippingConfig = {
      origin_city: 'Purwokerto Utara',
      methods: {
        self_pickup: {
          enabled: true,
          label: 'Self Pick-up',
          flat_fee: 0,
        },
        in_house: {
          enabled: true,
          label: 'Kurir In-House',
          flat_fee: 10000,
          areas: ['53111'],
        },
        expedition: {
          enabled: true,
          label: 'Ekspedisi',
          base_per_kg: 12000,
          area_rates_per_kg: { jateng: 14000 },
        },
      },
    };
    expect(shippingConfigUpdateSchema.safeParse(validShippingConfig).success).toBe(
      true,
    );
    expect(
      storeSettingsUpdateSchema.safeParse({
        shippingConfig: { ...validShippingConfig, unexpected: true },
      }).success,
    ).toBe(false);
    expect(
      storeSettingsUpdateSchema.safeParse({
        shippingConfig: {
          ...validShippingConfig,
          methods: {
            ...validShippingConfig.methods,
            self_pickup: {
              ...validShippingConfig.methods.self_pickup,
              extraFlag: 1,
            },
          },
        },
      }).success,
    ).toBe(false);
  });
});
