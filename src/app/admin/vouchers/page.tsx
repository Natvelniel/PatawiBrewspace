import type { Metadata } from 'next';
import { AdminVouchersClient } from '@/components/admin/AdminVouchersClient';
import { resolveAdminPageAccess } from '@/lib/auth/admin-page';
import { listAdminVouchers } from '@/lib/services/vouchers';
import type { VoucherDto } from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Voucher & Promo | Admin Patawi',
};

export default async function AdminVouchersPage() {
  const access = await resolveAdminPageAccess();
  if (access.status !== 'authorized') {
    return null;
  }

  let initialVouchers: VoucherDto[] = [];
  let initialError: string | null = null;

  try {
    initialVouchers = await listAdminVouchers({ actor: access.actor });
  } catch (err) {
    console.error('AdminVouchersPage SSR failed', err);
    initialError = 'Gagal memuat daftar voucher. Silakan coba lagi.';
  }

  return (
    <AdminVouchersClient
      initialVouchers={initialVouchers}
      initialError={initialError}
    />
  );
}
