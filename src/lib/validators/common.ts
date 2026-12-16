import { z } from 'zod';
import {
  GRIND_PROFILES,
  MEMBER_STATUSES,
  ORDER_STATUSES,
  PAYMENT_MODES,
  SHIPPING_METHODS,
  STOCK_ADJUST_REASONS,
} from '@/lib/types/domain';

const WA_CANONICAL_REGEX = /^628\d{8,14}$/;
const LOCAL_IMAGE_REGEX = /^\/(?:img|assets)\/[a-zA-Z0-9._/-]+$/;
const SUPABASE_HOST_REGEX = /^[a-z0-9-]+\.supabase\.co$/i;
const SUPABASE_PUBLIC_PREFIX = '/storage/v1/object/public/';

export function normalizeWhatsappNumber(raw: string): string {
  const stripped = raw.trim().replace(/[\s\-()]+/g, '').replace(/^\+/, '');
  const normalized = stripped.startsWith('08')
    ? `62${stripped.slice(1)}`
    : stripped;

  if (!WA_CANONICAL_REGEX.test(normalized)) {
    throw new Error(
      'Nomor WhatsApp tidak valid. Gunakan format 08... atau 628... (9-15 digit setelah 62).',
    );
  }

  return normalized;
}

export const whatsappNumberSchema = z
  .string()
  .trim()
  .min(1, 'Nomor WhatsApp wajib diisi')
  .transform((value, ctx) => {
    try {
      return normalizeWhatsappNumber(value);
    } catch (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          err instanceof Error ? err.message : 'Nomor WhatsApp tidak valid',
      });
      return z.NEVER;
    }
  });

export function isSafeImageUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value || value.includes('..') || value.includes('\\')) {
    return false;
  }

  if (value.startsWith('/')) {
    // Reject protocol-relative paths (`//...`), queries, and hashes on local assets.
    return (
      !value.startsWith('//') &&
      !value.includes('//') &&
      LOCAL_IMAGE_REGEX.test(value)
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  if (
    parsed.protocol !== 'https:' ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.hash !== ''
  ) {
    return false;
  }

  const configuredSupabaseHost = (() => {
    const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!envUrl) return null;
    try {
      const u = new URL(envUrl);
      return u.protocol === 'https:' ? u.hostname.toLowerCase() : null;
    } catch {
      return null;
    }
  })();

  const hostname = parsed.hostname.toLowerCase();
  const isAllowedHost =
    configuredSupabaseHost !== null
      ? hostname === configuredSupabaseHost
      : SUPABASE_HOST_REGEX.test(hostname);

  return (
    isAllowedHost &&
    parsed.pathname.startsWith(SUPABASE_PUBLIC_PREFIX) &&
    parsed.pathname.length > SUPABASE_PUBLIC_PREFIX.length &&
    !parsed.pathname.includes('..')
  );
}

export const safeImageUrlSchema = z
  .string()
  .trim()
  .min(1, 'URL gambar wajib diisi')
  .refine(
    isSafeImageUrl,
    'URL gambar harus berupa path /img/... atau /assets/... yang aman atau URL publik HTTPS Supabase Storage.',
  );

export const grindProfileSchema = z.enum(GRIND_PROFILES);
export const shippingMethodSchema = z.enum(SHIPPING_METHODS);
export const paymentModeSchema = z.enum(PAYMENT_MODES);
export const orderStatusSchema = z.enum(ORDER_STATUSES);
export const memberStatusSchema = z.enum(MEMBER_STATUSES);
export const stockAdjustReasonSchema = z.enum(STOCK_ADJUST_REASONS);

export const cursorPaginationSchema = z.object({
  cursor: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
