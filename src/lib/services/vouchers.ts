import type postgres from 'postgres';
import { z } from 'zod';
import { resolveAdminActor, type AdminActorDeps } from '@/lib/auth/guards';
import { getSql } from '@/lib/db/client';
import { ServiceHttpError, toIsoString } from '@/lib/services/request-context';
import type { VoucherDto } from '@/lib/types/domain';

export class VoucherError extends ServiceHttpError {
  constructor(statusCode: number, message: string, issues?: z.ZodIssue[]) {
    super(statusCode, message, issues);
    this.name = 'VoucherError';
  }
}

export interface VoucherRow {
  code: string;
  discount_type: 'nominal' | 'percent';
  discount_amount: number;
  percent_value: number | null;
  min_spend: number;
  description: string;
  max_uses: number | null;
  used_count: number;
  is_active: boolean;
  expires_at: string | Date | null;
}

export function mapVoucherRow(row: VoucherRow): VoucherDto {
  return {
    code: row.code,
    discountType: row.discount_type,
    discountAmount: Number(row.discount_amount),
    percentValue: row.percent_value !== null ? Number(row.percent_value) : null,
    minSpend: Number(row.min_spend),
    description: row.description ?? '',
    maxUses: row.max_uses !== null ? Number(row.max_uses) : null,
    usedCount: Number(row.used_count ?? 0),
    isActive: Boolean(row.is_active),
    expiresAt: toIsoString(row.expires_at),
  };
}

export const voucherValidateInputSchema = z
  .object({
    code: z.string().trim().min(1, 'Kode voucher wajib diisi').max(40),
    subtotal: z.number().int().nonnegative(),
  })
  .strict();

export const voucherUpsertInputSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, 'Kode voucher minimal 3 karakter')
      .max(40)
      .transform((v) => v.toUpperCase()),
    discountType: z.enum(['nominal', 'percent']).default('nominal'),
    discountAmount: z.number().int().min(0).default(0),
    percentValue: z.number().int().min(1).max(100).nullable().optional(),
    minSpend: z.number().int().min(0).default(0),
    description: z.string().trim().max(300).optional().default(''),
    maxUses: z.number().int().positive().nullable().optional(),
    isActive: z.boolean().optional().default(true),
    expiresAt: z.string().datetime().nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.discountType === 'percent') {
      if (!data.percentValue) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['percentValue'],
          message: 'Persentase diskon (1-100) wajib diisi untuk tipe persen.',
        });
      }
      if (data.discountAmount > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['discountAmount'],
          message: 'Nominal diskon harus 0 untuk tipe persen.',
        });
      }
    }
    if (data.discountType === 'nominal') {
      if (data.discountAmount <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['discountAmount'],
          message: 'Nominal diskon harus lebih dari 0 untuk tipe nominal.',
        });
      }
      if (data.percentValue !== null && data.percentValue !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['percentValue'],
          message: 'Persentase diskon harus kosong untuk tipe nominal.',
        });
      }
    }
  });

export function computeVoucherDiscount(
  voucher: Pick<
    VoucherDto,
    'discountType' | 'discountAmount' | 'percentValue' | 'minSpend' | 'isActive' | 'maxUses' | 'usedCount' | 'expiresAt'
  >,
  subtotal: number,
  now: Date = new Date(),
): { valid: true; discountAmount: number } | { valid: false; message: string } {
  if (!voucher.isActive) {
    return { valid: false, message: 'Kode voucher sudah tidak aktif.' };
  }
  if (voucher.expiresAt && new Date(voucher.expiresAt).getTime() <= now.getTime()) {
    return { valid: false, message: 'Kode voucher sudah kedaluwarsa.' };
  }
  if (voucher.maxUses !== null && voucher.usedCount >= voucher.maxUses) {
    return { valid: false, message: 'Kuota penggunaan voucher sudah habis.' };
  }
  if (subtotal < voucher.minSpend) {
    return {
      valid: false,
      message: `Minimal belanja Rp ${voucher.minSpend.toLocaleString('id-ID')} untuk menggunakan voucher ini.`,
    };
  }

  const rawDiscount =
    voucher.discountType === 'percent' && voucher.percentValue
      ? Math.round((subtotal * voucher.percentValue) / 100)
      : voucher.discountAmount;

  return {
    valid: true,
    discountAmount: Math.max(0, Math.min(subtotal, rawDiscount)),
  };
}

export async function validateVoucherPublic(
  rawInput: unknown,
  deps?: { sql?: postgres.Sql; now?: () => Date },
): Promise<{
  valid: boolean;
  message: string;
  discountAmount: number;
  voucher: VoucherDto | null;
}> {
  const parsed = voucherValidateInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new VoucherError(
      400,
      parsed.error.issues[0]?.message ?? 'Input validasi voucher tidak valid.',
      parsed.error.issues,
    );
  }

  const code = parsed.data.code.trim().toUpperCase();
  const sql = deps?.sql ?? getSql();
  const rows = await sql<VoucherRow[]>`
    SELECT
      code, discount_type, discount_amount, percent_value, min_spend,
      description, max_uses, used_count, is_active, expires_at
    FROM public.vouchers
    WHERE code = ${code}
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) {
    return {
      valid: false,
      message: 'Kode voucher tidak valid atau tidak dapat digunakan.',
      discountAmount: 0,
      voucher: null,
    };
  }

  const voucher = mapVoucherRow(row);
  const check = computeVoucherDiscount(
    voucher,
    parsed.data.subtotal,
    (deps?.now ?? (() => new Date()))(),
  );
  if (!check.valid) {
    return {
      valid: false,
      message: 'Kode voucher tidak valid atau tidak dapat digunakan.',
      discountAmount: 0,
      voucher: null,
    };
  }

  // Strip internal quota metadata (maxUses/usedCount) from public validation response.
  return {
    valid: true,
    message: `Voucher ${voucher.code} berhasil dipasang!`,
    discountAmount: check.discountAmount,
    voucher: {
      ...voucher,
      maxUses: null,
      usedCount: 0,
    },
  };
}

export async function listAdminVouchers(
  deps?: AdminActorDeps,
): Promise<VoucherDto[]> {
  await resolveAdminActor(deps);
  const sql = deps?.sql ?? getSql();
  const rows = await sql<VoucherRow[]>`
    SELECT
      code, discount_type, discount_amount, percent_value, min_spend,
      description, max_uses, used_count, is_active, expires_at
    FROM public.vouchers
    ORDER BY created_at DESC, code ASC
  `;
  return rows.map(mapVoucherRow);
}

export async function upsertAdminVoucher(
  rawInput: unknown,
  deps?: AdminActorDeps,
): Promise<VoucherDto> {
  await resolveAdminActor(deps);
  const parsed = voucherUpsertInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new VoucherError(
      400,
      parsed.error.issues[0]?.message ?? 'Data voucher tidak valid.',
      parsed.error.issues,
    );
  }

  const d = parsed.data;
  const sql = deps?.sql ?? getSql();
  const rows = await sql<VoucherRow[]>`
    INSERT INTO public.vouchers (
      code, discount_type, discount_amount, percent_value, min_spend,
      description, max_uses, is_active, expires_at
    ) VALUES (
      ${d.code},
      ${d.discountType},
      ${d.discountAmount},
      ${d.percentValue ?? null},
      ${d.minSpend},
      ${d.description},
      ${d.maxUses ?? null},
      ${d.isActive},
      ${d.expiresAt ?? null}
    )
    ON CONFLICT (code) DO UPDATE SET
      discount_type = EXCLUDED.discount_type,
      discount_amount = EXCLUDED.discount_amount,
      percent_value = EXCLUDED.percent_value,
      min_spend = EXCLUDED.min_spend,
      description = EXCLUDED.description,
      max_uses = EXCLUDED.max_uses,
      is_active = EXCLUDED.is_active,
      expires_at = EXCLUDED.expires_at
    RETURNING
      code, discount_type, discount_amount, percent_value, min_spend,
      description, max_uses, used_count, is_active, expires_at
  `;

  return mapVoucherRow(rows[0]);
}

export async function toggleAdminVoucher(
  rawCode: string,
  deps?: AdminActorDeps,
): Promise<VoucherDto> {
  await resolveAdminActor(deps);
  const code = rawCode.trim().toUpperCase();
  const sql = deps?.sql ?? getSql();
  const rows = await sql<VoucherRow[]>`
    UPDATE public.vouchers
    SET is_active = NOT is_active
    WHERE code = ${code}
    RETURNING
      code, discount_type, discount_amount, percent_value, min_spend,
      description, max_uses, used_count, is_active, expires_at
  `;
  if (!rows[0]) {
    throw new VoucherError(404, 'Voucher tidak ditemukan.');
  }
  return mapVoucherRow(rows[0]);
}

export async function deleteAdminVoucher(
  rawCode: string,
  deps?: AdminActorDeps,
): Promise<{ deleted: true; code: string; softDisabled: boolean }> {
  await resolveAdminActor(deps);
  const code = rawCode.trim().toUpperCase();
  const sql = deps?.sql ?? getSql();
  // Soft-disable to preserve order/voucher history references.
  const rows = await sql<{ code: string; is_active: boolean }[]>`
    UPDATE public.vouchers
    SET is_active = false
    WHERE code = ${code}
    RETURNING code, is_active
  `;
  if (!rows[0]) {
    throw new VoucherError(404, 'Voucher tidak ditemukan.');
  }
  return { deleted: true, code, softDisabled: true };
}
