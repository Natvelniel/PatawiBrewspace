import { z } from 'zod';
import {
  grindProfileSchema,
  paymentModeSchema,
  shippingMethodSchema,
  whatsappNumberSchema,
} from '@/lib/validators/common';

export const cartItemInputSchema = z
  .object({
    variantId: z.string().uuid('ID varian produk tidak valid'),
    grindProfile: grindProfileSchema,
    qty: z
      .number()
      .int('Jumlah harus bilangan bulat')
      .min(1, 'Minimal pembelian 1')
      .max(100, 'Maksimal pembelian 100 per item'),
  })
  .strict();

export const shippingQuoteInputSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            variantId: z.string().uuid('ID varian produk tidak valid'),
            qty: z.number().int().min(1).max(100),
          })
          .strict(),
      )
      .min(1, 'Keranjang tidak boleh kosong')
      .max(50, 'Maksimal 50 item per perhitungan'),
    shippingMethod: shippingMethodSchema,
    shippingAreaCode: z.string().trim().max(64).optional().default(''),
  })
  .strict();

export const checkoutInputSchema = z
  .object({
    customerName: z
      .string()
      .trim()
      .min(2, 'Nama penerima minimal 2 karakter')
      .max(120, 'Nama penerima maksimal 120 karakter'),
    customerWa: whatsappNumberSchema,
    shippingMethod: shippingMethodSchema,
    shippingAddress: z.string().trim().max(500).optional().default(''),
    shippingAreaCode: z.string().trim().max(64).optional().default(''),
    paymentMode: paymentModeSchema.default('online'),
    note: z.string().trim().max(500).optional().default(''),
    turnstileToken: z.string().trim().max(2048).optional().default(''),
    items: z
      .array(cartItemInputSchema)
      .min(1, 'Keranjang belanja masih kosong')
      .max(50, 'Maksimal 50 baris item per pesanan'),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.shippingMethod !== 'self_pickup' &&
      data.shippingAddress.trim().length < 5
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['shippingAddress'],
        message: 'Alamat pengiriman wajib diisi minimal 5 karakter',
      });
    }
  });

export const orderLookupInputSchema = z
  .object({
    orderId: z.string().trim().min(3, 'ID pesanan wajib diisi').max(64),
    token: z.string().trim().min(6, 'Token pesanan wajib diisi').max(256),
  })
  .strict();

export const memberRequestInputSchema = z
  .object({
    phoneWa: whatsappNumberSchema,
    businessName: z
      .string()
      .trim()
      .min(2, 'Nama usaha atau kedai minimal 2 karakter')
      .max(120),
    fullName: z.string().trim().min(2).max(120).optional(),
  })
  .strict();
