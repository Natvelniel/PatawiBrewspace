import type { Metadata } from 'next';
import { AdminMembersClient } from '@/components/admin/AdminMembersClient';
import { resolveAdminPageAccess } from '@/lib/auth/admin-page';
import { listAdminMembers } from '@/lib/services/admin-orders';
import type { AdminMemberDto, MemberStatus } from '@/lib/types/domain';
import { memberStatusSchema } from '@/lib/validators/common';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Member B2B | Admin Patawi',
};

function readParam(value: string | string[] | undefined): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return (value[0] ?? '').trim();
  return '';
}

export default async function AdminMembersPage({
  searchParams,
}: {
  searchParams: Promise<{
    memberStatus?: string | string[];
    q?: string | string[];
  }>;
}) {
  const access = await resolveAdminPageAccess();
  if (access.status !== 'authorized') {
    return null;
  }

  const resolvedParams = await searchParams;
  const rawStatus = readParam(resolvedParams.memberStatus);
  const parsedStatus = memberStatusSchema.safeParse(rawStatus);
  const statusFilter: MemberStatus | 'all' = parsedStatus.success
    ? parsedStatus.data
    : 'all';
  const query = readParam(resolvedParams.q);

  let initialItems: AdminMemberDto[] = [];
  let initialError: string | null = null;

  try {
    const qs = new URLSearchParams();
    if (statusFilter !== 'all') qs.set('memberStatus', statusFilter);
    if (query) qs.set('q', query);
    const queryStr = qs.toString();

    const result = await listAdminMembers(
      new Request(
        `http://localhost/api/admin/members${queryStr ? `?${queryStr}` : ''}`,
      ),
      { actor: access.actor },
    );
    initialItems = result.items;
  } catch (err) {
    console.error('AdminMembersPage SSR failed', err);
    initialError = 'Gagal memuat daftar member B2B. Silakan coba lagi.';
  }

  return (
    <AdminMembersClient
      initialItems={initialItems}
      initialStatusFilter={statusFilter}
      initialQuery={query}
      initialError={initialError}
    />
  );
}
