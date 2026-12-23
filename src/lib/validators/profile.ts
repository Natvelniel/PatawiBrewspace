import { z } from 'zod';
import {
  grindProfileSchema,
  whatsappNumberSchema,
} from '@/lib/validators/common';

export const DEFAULT_COURIERS = ['gosend', 'pickup'] as const;

export const updateProfileInputSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Nama lengkap minimal 2 karakter.')
      .max(120, 'Nama lengkap maksimal 120 karakter.')
      .optional(),
    phoneWa: z
      .union([whatsappNumberSchema, z.literal(''), z.null()])
      .optional()
      .transform((value) => (value === '' ? null : value)),
    businessName: z
      .union([
        z.string().trim().max(160, 'Nama usaha/kedai maksimal 160 karakter.'),
        z.null(),
      ])
      .optional()
      .transform((value) => {
        if (value === undefined) return undefined;
        if (value === null || value.trim() === '') return null;
        return value.trim();
      }),
    defaultGrind: grindProfileSchema.nullable().optional(),
    defaultCourier: z.enum(DEFAULT_COURIERS).nullable().optional(),
  })
  .strict()
  .refine(
    (obj) => Object.keys(obj).length > 0,
    'Minimal satu data profil harus diisi untuk diperbarui.',
  );

export const createAddressInputSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1, 'Label alamat wajib diisi (mis. Rumah, Kedai).')
      .max(40, 'Label alamat maksimal 40 karakter.'),
    recipientName: z
      .string()
      .trim()
      .min(2, 'Nama penerima minimal 2 karakter.')
      .max(120, 'Nama penerima maksimal 120 karakter.'),
    recipientWa: whatsappNumberSchema,
    address: z
      .string()
      .trim()
      .min(5, 'Alamat lengkap minimal 5 karakter.')
      .max(500, 'Alamat lengkap maksimal 500 karakter.'),
    city: z
      .string()
      .trim()
      .min(3, 'Kota / Kecamatan minimal 3 karakter.')
      .max(120, 'Kota / Kecamatan maksimal 120 karakter.'),
    postalCode: z
      .string()
      .trim()
      .max(12, 'Kode pos maksimal 12 karakter.')
      .optional()
      .default(''),
    deliveryNote: z
      .string()
      .trim()
      .max(200, 'Catatan kurir maksimal 200 karakter.')
      .optional()
      .default(''),
    isDefault: z.boolean().optional().default(false),
  })
  .strict();

export const updateAddressInputSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1, 'Label alamat wajib diisi.')
      .max(40, 'Label alamat maksimal 40 karakter.')
      .optional(),
    recipientName: z
      .string()
      .trim()
      .min(2, 'Nama penerima minimal 2 karakter.')
      .max(120, 'Nama penerima maksimal 120 karakter.')
      .optional(),
    recipientWa: whatsappNumberSchema.optional(),
    address: z
      .string()
      .trim()
      .min(5, 'Alamat lengkap minimal 5 karakter.')
      .max(500, 'Alamat lengkap maksimal 500 karakter.')
      .optional(),
    city: z
      .string()
      .trim()
      .min(3, 'Kota / Kecamatan minimal 3 karakter.')
      .max(120, 'Kota / Kecamatan maksimal 120 karakter.')
      .optional(),
    postalCode: z
      .string()
      .trim()
      .max(12, 'Kode pos maksimal 12 karakter.')
      .optional(),
    deliveryNote: z
      .string()
      .trim()
      .max(200, 'Catatan kurir maksimal 200 karakter.')
      .optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine(
    (obj) => Object.keys(obj).length > 0,
    'Minimal satu data alamat harus diisi untuk diperbarui.',
  );

export const addressIdSchema = z
  .string()
  .uuid('ID alamat tidak valid.');
