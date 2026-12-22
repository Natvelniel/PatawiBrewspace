import type { Metadata } from 'next';
import { AdminSettingsClient } from '@/components/admin/AdminSettingsClient';
import { resolveAdminPageAccess } from '@/lib/auth/admin-page';
import { getAdminSettings } from '@/lib/services/admin-orders';
import type { AdminSettingsResponse } from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pengaturan Toko | Admin Patawi',
};

export default async function AdminSettingsPage() {
  const access = await resolveAdminPageAccess();
  if (access.status !== 'authorized') {
    return null;
  }

  let initialSettings: AdminSettingsResponse | null = null;
  let initialError: string | null = null;

  try {
    initialSettings = await getAdminSettings({ actor: access.actor });
  } catch (err) {
    console.error('AdminSettingsPage SSR failed', err);
    initialError = 'Gagal memuat pengaturan toko. Silakan coba lagi.';
  }

  return (
    <AdminSettingsClient
      initialSettings={initialSettings}
      initialError={initialError}
    />
  );
}
