import type { ReactNode } from 'react';
import { PublicShell } from '@/components/layout/PublicShell';
import { getPublicStoreStatus } from '@/lib/services/catalog';
import type { StoreStatusDto } from '@/lib/types/domain';

export default async function PublicLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  let initialStoreStatus: StoreStatusDto | null = null;

  if (process.env.NEXT_PHASE !== 'phase-production-build') {
    try {
      initialStoreStatus = await getPublicStoreStatus();
    } catch {
      initialStoreStatus = null;
    }
  }

  return (
    <PublicShell initialStoreStatus={initialStoreStatus}>
      {children}
    </PublicShell>
  );
}
