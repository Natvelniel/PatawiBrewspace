import { Key, LockSimple } from '@phosphor-icons/react/dist/ssr';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicShell } from '@/components/layout/PublicShell';
import { OrderDetailView } from '@/components/orders/OrderDetailView';
import { getVerifiedAuthActor } from '@/lib/auth/supabase-server';
import { getOptionalStoreStatus } from '@/lib/services/catalog';
import { getOrderForViewer } from '@/lib/services/order-state';
import type { OrderDetail } from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Detail Pesanan | Patawi Coffee Roastery',
  description:
    'Pantau status pesanan, hitung mundur batas pembayaran, dan detail pengiriman Patawi Coffee Roastery.',
};

interface OrderPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
}

function normalizeParam(value: string | string[] | undefined): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return (value[0] ?? '').trim();
  return '';
}

export default async function OrderDetailPage({
  params,
  searchParams,
}: OrderPageProps) {
  const [{ id: rawId }, resolvedSearch, storeStatus] = await Promise.all([
    params,
    searchParams,
    getOptionalStoreStatus(),
  ]);

  let orderId = rawId;
  try {
    orderId = decodeURIComponent(rawId);
  } catch {
    orderId = rawId;
  }
  const token = normalizeParam(resolvedSearch.token);

  let order: OrderDetail | null = null;
  let loadError = false;

  try {
    const actor = await getVerifiedAuthActor();
    order = await getOrderForViewer({
      orderId,
      token: token || undefined,
      actor,
    });
  } catch (err) {
    console.error('OrderDetailPage SSR failed', err);
    loadError = true;
  }

  return (
    <PublicShell initialStoreStatus={storeStatus}>
      {loadError ? (
        <div className="mx-auto max-w-lg px-4 pt-8 sm:px-6">
          <section
            role="alert"
            className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-6 text-[var(--color-danger)]"
          >
            <h1 className="font-display text-xl font-bold">
              Gagal Memuat Detail Pesanan
            </h1>
            <p className="text-sm leading-relaxed">
              Terjadi kendala sementara saat mengambil data pesanan. Muat ulang
              halaman atau gunakan halaman pelacakan pesanan.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/orders/lookup?orderId=${encodeURIComponent(orderId)}`}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
              >
                Lacak dengan Token
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/40 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-canvas)]"
              >
                Kembali ke Katalog
              </Link>
            </div>
          </section>
        </div>
      ) : !order ? (
        <div className="mx-auto max-w-lg px-4 pt-8 sm:px-6">
          <section className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-6">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-canvas)] text-[var(--color-text-accent)]">
                <LockSimple size={22} weight="bold" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h1 className="font-display text-xl font-bold text-[var(--color-text-primary)]">
                  Akses Pesanan Diperlukan
                </h1>
                <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                  Pesanan{' '}
                  <strong className="tabular-nums text-[var(--color-text-primary)]">
                    {orderId}
                  </strong>{' '}
                  tidak ditemukan atau memerlukan token akses pesanan maupun
                  akun pemilik pesanan yang terverifikasi.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href={`/orders/lookup?orderId=${encodeURIComponent(orderId)}`}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
              >
                <Key size={16} weight="bold" aria-hidden="true" />
                <span>Masukkan Token Pesanan</span>
              </Link>

              <Link
                href="/account"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
              >
                Masuk ke Akun
              </Link>
            </div>
          </section>
        </div>
      ) : (
        <OrderDetailView
          initialOrder={order}
          token={token || undefined}
          serverNowIso={new Date().toISOString()}
        />
      )}
    </PublicShell>
  );
}
