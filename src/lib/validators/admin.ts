import { z } from 'zod';
import {
  memberStatusSchema,
  orderStatusSchema,
  safeImageUrlSchema,
  stockAdjustReasonSchema,
} from '@/lib/validators/common';

// Strict object rejects any `stock` field so product metadata updates never overwrite live inventory.
export const variantUpsertInputSchema = z
  .object({
    id: z.string().uuid('ID varian tidak valid').optional(),
    sku: z
      .string()
      .trim()
      .min(2, 'SKU minimal 2 karakter')
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/, 'SKU hanya boleh huruf, angka, - atau _'),
    sizeGrams: z.number().int().positive('Ukuran gram harus lebih dari 0'),
    weightGrams: z
      .number()
      .int()
      .positive('Berat pengiriman harus lebih dari 0'),
    priceRegular: z.number().int().positive('Harga regular harus lebih dari 0'),
    priceMember: z.number().int().positive('Harga member harus lebih dari 0'),
    isActive: z.boolean().default(true),
    version: z.number().int().min(1).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.priceMember > data.priceRegular) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['priceMember'],
        message: 'Harga member tidak boleh melebihi harga regular',
      });
    }
    if (data.weightGrams < data.sizeGrams) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['weightGrams'],
        message: 'Berat pengiriman harus minimal sama dengan ukuran bersih',
      });
    }
  });

export const productUpsertSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9-]+$/, 'ID produk hanya boleh huruf kecil, angka, dan -')
      .optional(),
    categoryId: z.string().trim().min(1, 'Kategori wajib dipilih'),
    roastId: z.string().trim().min(1, 'Level roast wajib dipilih'),
    name: z.string().trim().min(2, 'Nama produk minimal 2 karakter').max(120),
    description: z.string().trim().max(2000).optional().default(''),
    tastingNotes: z.string().trim().max(500).optional().default(''),
    imageUrl: safeImageUrlSchema,
    isActive: z.boolean().default(true),
    version: z.number().int().min(1).optional(),
    subtitle: z.string().trim().max(120).optional().default(''),
    region: z.string().trim().max(120).optional().default(''),
    altitude: z.string().trim().max(120).optional().default(''),
    process: z.string().trim().max(120).optional().default('Washed'),
    flavorNotes: z.array(z.string().trim().min(1).max(60)).max(12).optional().default([]),
    acidityScore: z.string().trim().max(60).optional().default('Medium'),
    bodyScore: z.string().trim().max(60).optional().default('Medium'),
    sweetnessScore: z.string().trim().max(60).optional().default('Sedang'),
    cuppingScore: z.number().min(50).max(100).optional().default(85),
    roastDateLabel: z.string().trim().max(120).optional().default('Sangrai: Fresh Batch'),
    rating: z.number().min(0).max(5).optional().default(4.8),
    badgeTag: z.string().trim().max(60).nullable().optional(),
    brewMethods: z.array(z.string().trim().min(1).max(60)).max(10).optional().default([]),
    variants: z
      .array(variantUpsertInputSchema)
      .min(1, 'Minimal harus ada 1 varian ukuran')
      .max(20),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seenSizes = new Set<number>();
    const seenSkus = new Set<string>();
    data.variants.forEach((variant, idx) => {
      if (seenSizes.has(variant.sizeGrams)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['variants', idx, 'sizeGrams'],
          message: 'Ukuran gram varian tidak boleh duplikat dalam satu produk',
        });
      }
      seenSizes.add(variant.sizeGrams);

      const normalizedSku = variant.sku.toUpperCase();
      if (seenSkus.has(normalizedSku)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['variants', idx, 'sku'],
          message: 'SKU varian tidak boleh duplikat',
        });
      }
      seenSkus.add(normalizedSku);
    });
  });

export const stockAdjustSchema = z
  .object({
    delta: z
      .number()
      .int('Delta stok harus bilangan bulat')
      .refine((v) => v !== 0, 'Delta stok tidak boleh 0'),
    reason: stockAdjustReasonSchema.default('admin_adjust'),
    note: z
      .string()
      .trim()
      .min(1, 'Alasan penyesuaian stok wajib diisi')
      .max(500),
  })
  .strict();

export const orderStatusUpdateSchema = z
  .object({
    status: orderStatusSchema,
    courierName: z.string().trim().max(120).optional(),
    trackingNumber: z.string().trim().max(120).optional(),
    cancelReason: z.string().trim().max(500).optional(),
    note: z.string().trim().max(500).optional().default(''),
    confirmManualPayment: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.status === 'Dikirim') {
      if (!data.courierName || data.courierName.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['courierName'],
          message: 'Nama kurir wajib diisi saat status Dikirim',
        });
      }
      if (!data.trackingNumber || data.trackingNumber.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['trackingNumber'],
          message: 'Nomor resi wajib diisi saat status Dikirim',
        });
      }
    }
    if (
      data.status === 'Dibatalkan' &&
      (!data.cancelReason || data.cancelReason.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cancelReason'],
        message: 'Alasan pembatalan wajib diisi',
      });
    }
  });

export const memberApprovalSchema = z
  .object({
    memberStatus: memberStatusSchema,
    memberTier: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

const courierPresetSchema = z
  .object({
    enabled: z.boolean(),
    label: z.string().trim().min(1).max(120),
    flat_fee: z.number().int().min(0),
    eta: z.string().trim().max(120).optional(),
    address: z.string().trim().max(500).optional(),
    hours: z.string().trim().max(120).optional(),
  })
  .strict();

export const shippingConfigUpdateSchema = z
  .object({
    origin_city: z.string().trim().min(1).max(200),
    methods: z
      .object({
        self_pickup: z
          .object({
            enabled: z.boolean(),
            label: z.string().trim().min(1).max(120),
            flat_fee: z.number().int().min(0),
            address: z.string().trim().max(500).optional(),
          })
          .strict(),
        in_house: z
          .object({
            enabled: z.boolean(),
            label: z.string().trim().min(1).max(120),
            flat_fee: z.number().int().min(0),
            areas: z.array(z.string().trim().min(1).max(64)).max(100),
          })
          .strict(),
        expedition: z
          .object({
            enabled: z.boolean(),
            label: z.string().trim().min(1).max(120),
            base_per_kg: z.number().int().min(0),
            area_rates_per_kg: z.record(z.string(), z.number().int().min(0)),
          })
          .strict(),
      })
      .strict(),
    // Legacy/compat courier preset map used by checkout UI; kept optional.
    couriers: z
      .object({
        gosend: courierPresetSchema.optional(),
        jne_reg: courierPresetSchema.optional(),
        jne_yes: courierPresetSchema.optional(),
        pickup: courierPresetSchema.optional(),
      })
      .catchall(courierPresetSchema)
      .optional(),
  })
  .strict();

export const storeSettingsUpdateSchema = z
  .object({
    storeStatus: z
      .object({
        is_open: z.boolean(),
        closed_message: z.string().trim().min(1).max(500),
      })
      .strict()
      .optional(),
    paymentConfig: z
      .object({
        allow_cod_pickup: z.boolean(),
        payment_expiry_minutes: z.number().int().min(5).max(1440),
      })
      .strict()
      .optional(),
    shippingConfig: shippingConfigUpdateSchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.storeStatus !== undefined ||
      data.paymentConfig !== undefined ||
      data.shippingConfig !== undefined,
    'Minimal satu pengaturan harus diperbarui',
  );
