import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import {
  adminErrorResponse,
  enforceRateLimit,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/services/request-context';
import {
  listAdminVouchers,
  upsertAdminVoucher,
} from '@/lib/services/vouchers';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'admin-read',
      limit: 120,
      windowMs: 60_000,
    });
    if (limited) return limited;
    const admin = await requireAdmin(request);
    const vouchers = await listAdminVouchers({ actor: admin });
    return jsonNoStore({ vouchers }, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'GET /api/admin/vouchers',
      'Gagal memuat daftar voucher.',
    );
  }
}

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'admin-write',
      limit: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;
    const admin = await requireAdmin(request);
    const body = await parseJsonBody(request);
    if (!body.ok) {
      return jsonNoStore({ error: body.error }, 400);
    }

    const voucher = await upsertAdminVoucher(body.data, { actor: admin });
    return jsonNoStore({ voucher }, 201);
  } catch (err) {
    return adminErrorResponse(
      err,
      'POST /api/admin/vouchers',
      'Gagal menyimpan voucher.',
    );
  }
}
