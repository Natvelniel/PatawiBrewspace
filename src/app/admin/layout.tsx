import { LockSimple, Storefront, UserCircle, WarningCircle } from '@phosphor-icons/react/dist/ssr';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { resolveAdminPageAccess } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Konsol Admin | Patawi Coffee Roastery',
  description:
    'Panel operasional admin untuk pesanan, katalog produk, buku besar stok, dan persetujuan member B2B Patawi Coffee Roastery.',
  robots: { index: false, follow: false },
};

const ACCESS_MESSAGES = {
  unauthenticated: {
    title: 'Masuk sebagai Admin Diperlukan',
    description:
      'Silakan masuk dengan akun admin atau owner Patawi yang telah terverifikasi untuk membuka konsol operasional.',
    tone: 'neutral' as const,
  },
  unconfirmed: {
    title: 'Verifikasi Email Admin Diperlukan',
    description:
      'Email akun Anda belum dikonfirmasi. Selesaikan verifikasi email melalui halaman akun sebelum mengakses konsol admin.',
    tone: 'warning' as const,
  },
  forbidden: {
    title: 'Akses Khusus Admin Patawi',
    description:
      'Akun yang sedang masuk tidak memiliki hak akses admin atau owner. Kembali ke storefront atau ganti akun di halaman akun.',
    tone: 'danger' as const,
  },
  db_unavailable: {
    title: 'Layanan Database Tidak Tersedia',
    description:
      'Sistem tidak dapat memverifikasi izin admin untuk sementara waktu. Coba muat ulang halaman beberapa saat lagi.',
    tone: 'danger' as const,
  },
};

export default async function AdminLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const access = await resolveAdminPageAccess();

  if (access.status !== 'authorized') {
    const info = ACCESS_MESSAGES[access.status];
    const Icon = info.tone === 'neutral' ? LockSimple : WarningCircle;

    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--color-bg-canvas)] px-4 py-12">
        <section
          aria-labelledby="admin-access-heading"
          className="w-full max-w-md space-y-5 rounded-[var(--ptw-radius-lg)] border border-transparent bg-[var(--card-bg)] p-6 shadow-[var(--ptw-shadow-float)]"
        >
          <div className="flex items-start gap-3">
            <span
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] ${
                info.tone === 'danger'
                  ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                  : info.tone === 'warning'
                    ? 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]'
                    : 'bg-[var(--color-bg-canvas)] text-[var(--color-text-accent)]'
              }`}
            >
              <Icon size={24} weight="bold" aria-hidden="true" />
            </span>
            <div className="space-y-1.5">
              <h1
                id="admin-access-heading"
                className="font-sans text-xl font-bold tracking-tight text-[var(--color-text-primary)]"
              >
                {info.title}
              </h1>
              <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {info.description}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-[var(--color-border)] pt-4 sm:flex-row sm:gap-3">
            <Link
              href="/account"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-white"
            >
              <UserCircle size={18} weight="bold" aria-hidden="true" />
              <span>Halaman Akun</span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
            >
              <Storefront size={18} aria-hidden="true" />
              <span>Kembali ke Toko</span>
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <AdminShell
      showBetaLogs={access.showBetaLogs}
      adminName={access.actor.fullName}
      adminEmail={access.actor.email}
    >
      {children}
    </AdminShell>
  );
}
