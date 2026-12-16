import { assertRuntimeConfig } from '@/lib/config/env';
import {
  adminErrorResponse,
  jsonNoStore,
  parseJsonBody,
} from '@/lib/services/request-context';
import { validateVoucherPublic } from '@/lib/services/vouchers';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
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
