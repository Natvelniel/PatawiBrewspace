import { requireAdmin } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import {
  adminErrorResponse,
  enforceRateLimit,
  jsonNoStore,
} from '@/lib/services/request-context';
import {
  deleteAdminVoucher,
  toggleAdminVoucher,
} from '@/lib/services/vouchers';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'admin-write',
      limit: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;
    const admin = await requireAdmin(request);
    const { code } = await context.params;
    const voucher = await toggleAdminVoucher(code, { actor: admin });
    return jsonNoStore({ voucher }, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'PATCH /api/admin/vouchers/[code]',
      'Gagal mengubah status voucher.',
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'admin-write',
      limit: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;
    const admin = await requireAdmin(request);
    const { code } = await context.params;
    const res = await deleteAdminVoucher(code, { actor: admin });
    return jsonNoStore(res, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'DELETE /api/admin/vouchers/[code]',
      'Gagal menghapus voucher.',
    );
  }
}
