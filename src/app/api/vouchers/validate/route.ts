import { assertRuntimeConfig } from '@/lib/config/env';
import {
  adminErrorResponse,
  enforceRateLimit,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/services/request-context';
import { validateVoucherPublic } from '@/lib/services/vouchers';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'voucher-validate',
      limit: 20,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const body = await parseJsonBody(request);
    if (!body.ok) {
      return jsonNoStore({ error: body.error }, 400);
    }

    const result = await validateVoucherPublic(body.data);
    return jsonNoStore(result, 200);
  } catch (err) {
    return adminErrorResponse(
      err,
      'POST /api/vouchers/validate',
      'Gagal memvalidasi kode voucher.',
    );
  }
}
