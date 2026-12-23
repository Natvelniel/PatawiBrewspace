import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AdminBetaLogsClient } from '@/components/admin/AdminBetaLogsClient';
import { isBetaLogsEnabled, resolveAdminPageAccess } from '@/lib/auth/admin-page';
import { listBetaNotificationLogs } from '@/lib/services/admin-orders';
import type { NotificationLogDto } from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Log Notifikasi Beta | Admin Patawi',
};

export default async function AdminBetaLogsPage() {
  if (!isBetaLogsEnabled()) {
    notFound();
  }

  const access = await resolveAdminPageAccess();
  if (access.status !== 'authorized') {
    return null;
  }

  let initialItems: NotificationLogDto[] = [];
  let initialNextCursor: string | null = null;
  let initialError: string | null = null;

  try {
    const result = await listBetaNotificationLogs(
      new Request('http://localhost/api/admin/beta-logs?limit=50'),
      { actor: access.actor },
    );
    initialItems = result.items;
    initialNextCursor = result.nextCursor;
  } catch (err) {
    console.error('AdminBetaLogsPage SSR failed', err);
    initialError = 'Gagal memuat log notifikasi beta. Silakan coba lagi.';
  }

  return (
    <AdminBetaLogsClient
      initialItems={initialItems}
      initialNextCursor={initialNextCursor}
      initialError={initialError}
    />
  );
}
