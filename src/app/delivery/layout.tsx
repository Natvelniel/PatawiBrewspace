import { LockSimple, Storefront, UserCircle, WarningCircle } from '@phosphor-icons/react/dist/ssr';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { resolveDeliveryPageAccess } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Portal Kurir DO | Patawi Coffee Roastery',
  description:
    'Dashboard operasional Kurir Delivery Order untuk pengantaran biji kopi sangrai segar Patawi Coffee.',
  robots: { index: false, follow: false },
};

const ACCESS_MESSAGES = {
  unauthenticated: {
    title: 'Masuk sebagai Kurir DO Diperlukan',
    description:
      'Silakan masuk dengan akun kurir DO, admin, atau owner Patawi yang telah terverifikasi.',
    tone: 'neutral' as const,
  },
  unconfirmed: {
    title: 'Verifikasi Email Diperlukan',
    description:
      'Email akun Anda belum dikonfirmasi. Selesaikan verifikasi email sebelum mengakses portal kurir.',
    tone: 'warning' as const,
  },
  forbidden: {
    title: 'Akses Khusus Kurir Patawi',
    description:
      'Akun yang sedang masuk tidak memiliki hak akses kurir DO. Kembali ke toko atau ganti akun.',
    tone: 'danger' as const,
  },
  db_unavailable: {
    title: 'Layanan Database Tidak Tersedia',
    description:
      'Sistem tidak dapat memverifikasi izin kurir untuk sementara waktu. Coba muat ulang beberapa saat lagi.',
    tone: 'danger' as const,
  },
};

export default async function DeliveryLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const access = await resolveDeliveryPageAccess();

  if (access.status !== 'authorized') {
    const info = ACCESS_MESSAGES[access.status];
    const Icon = info.tone === 'neutral' ? LockSimple : WarningCircle;

    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAF7F2] px-4 py-12">
        <section className="w-full max-w-md space-y-5 rounded-3xl border border-[#ECE4DA] bg-white p-6 shadow-lg">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FDF3EB] text-[#865225]">
              <Icon size={24} weight="bold" aria-hidden="true" />
            </span>
            <div className="space-y-1.5">
              <h1 className="font-serif text-xl font-bold text-[#26160F]">
                {info.title}
              </h1>
              <p className="text-sm leading-relaxed text-[#5C4D46]">
                {info.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 border-t border-[#ECE4DA] pt-4">
            <Link
              href="/account"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#26160F] px-4 py-2 text-sm font-semibold text-[#FDB882] hover:bg-[#382015]"
            >
              <UserCircle size={18} weight="bold" aria-hidden="true" />
              <span>Halaman Akun</span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#ECE4DA] bg-[#FAF7F2] px-4 py-2 text-sm font-semibold text-[#26160F] hover:bg-[#EFE8E0]"
            >
              <Storefront size={18} aria-hidden="true" />
              <span>Kembali ke Toko</span>
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}
