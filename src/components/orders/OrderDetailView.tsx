'use client';

import {
  ArrowClockwise,
  ArrowSquareOut,
  MagnifyingGlass,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { OrderStepper } from '@/components/orders/OrderStepper';
import { PaymentCountdown } from '@/components/orders/PaymentCountdown';
import { SimulatorPanel } from '@/components/orders/SimulatorPanel';
import { STORE_ADDRESS } from '@/lib/config/brand';
import { formatGrams, formatOrderDateTime, formatRupiah } from '@/lib/format';
import type {
  OrderDetail,
  PaymentStatus,
  ShippingMethod,
} from '@/lib/types/domain';

export interface OrderDetailViewProps {
  initialOrder: OrderDetail;
  token?: string;
  serverNowIso: string;
}

const SHIPPING_LABELS: Record<ShippingMethod, string> = {
  self_pickup: 'Self Pick-up di Roastery',
  in_house: 'Kurir In-House Purwokerto',
  expedition: 'Ekspedisi',
};

const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Belum Dibayar',
  paid: 'Lunas',
  expired: 'Kedaluwarsa',
  failed: 'Gagal',
  refunded: 'Dikembalikan',
};

function isExternalPaymentUrl(url: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocalHttp) {
      return false;
    }
    return !parsed.pathname.startsWith('/orders/');
  } catch {
    return false;
  }
}

export function OrderDetailView({
  initialOrder,
  token,
  serverNowIso,
}: OrderDetailViewProps) {
  const router = useRouter();
  const [orderOverride, setOrderOverride] = useState<{
    base: OrderDetail;
    next: OrderDetail;
  } | null>(null);
  const [qrState, setQrState] = useState<{ payload: string; dataUrl: string } | null>(null);

  const order =
    orderOverride && orderOverride.base === initialOrder
      ? orderOverride.next
      : initialOrder;

  const hasQrString =
    order.status === 'Menunggu Pembayaran' &&
    Boolean(order.qrString && order.qrString.trim());
  const qrPayload = hasQrString && order.qrString ? order.qrString.trim() : '';
  const qrDataUrl =
    qrPayload && qrState?.payload === qrPayload ? qrState.dataUrl : null;

  useEffect(() => {
    if (!qrPayload) {
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#26160F', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrState({ payload: qrPayload, dataUrl: url });
      })
      .catch(() => {
        if (!cancelled) setQrState(null);
      });
    return () => {
      cancelled = true;
    };
  }, [qrPayload]);

  const paymentBadgeClasses =
    order.paymentStatus === 'paid'
      ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
      : order.paymentStatus === 'expired' || order.paymentStatus === 'failed'
        ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
        : 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]';

  const statusBadgeClasses =
    order.status === 'Selesai' || order.status === 'Siap Diambil'
      ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
      : order.status === 'Dibatalkan'
        ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
        : order.status === 'Kedaluwarsa'
          ? 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]'
          : 'bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] border border-[var(--color-border)]';

  const showExternalPayButton =
    order.status === 'Menunggu Pembayaran' &&
    !order.canSimulate &&
    !hasQrString &&
    isExternalPaymentUrl(order.paymentUrl);

  const showMissingPaymentLinkFallback =
    order.status === 'Menunggu Pembayaran' &&
    !order.canSimulate &&
    !hasQrString &&
    !showExternalPayButton;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 pt-5 sm:px-6 sm:pt-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[var(--color-text-accent)]">
            Detail & Pelacakan Pesanan
          </p>
          <h1 className="font-display text-2xl font-bold tabular-nums text-[var(--color-text-primary)] sm:text-3xl">
            {order.id}
          </h1>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Dibuat pada {formatOrderDateTime(order.createdAt)} WIB
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2.5 py-1 text-xs font-semibold ${statusBadgeClasses}`}
          >
            {order.status}
          </span>
          <span
            className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2.5 py-1 text-xs font-semibold ${paymentBadgeClasses}`}
          >
            {PAYMENT_STATUS_LABELS[order.paymentStatus]}
          </span>
          {order.isMemberPricing && (
            <span className="inline-flex items-center rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-anchor)] px-2.5 py-1 text-xs font-semibold text-[var(--color-accent)]">
              Harga Member B2B
            </span>
          )}
        </div>
      </div>

      <OrderStepper
        status={order.status}
        shippingMethod={order.shippingMethod}
        cancelReason={order.cancelReason}
      />

      {order.status === 'Menunggu Pembayaran' && (
        <section
          aria-label="Informasi pembayaran"
          className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--color-text-primary)]">
                Pembayaran Pesanan
              </h2>
              <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
                Total yang harus dibayar:{' '}
                <strong className="tabular-nums text-[var(--color-text-primary)]">
                  {formatRupiah(order.grandTotal)}
                </strong>
              </p>
            </div>

            {showExternalPayButton && (
              <a
                href={order.paymentUrl!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
              >
                <span>Bayar Sekarang</span>
                <ArrowSquareOut size={16} aria-hidden="true" />
              </a>
            )}
          </div>

          {hasQrString && (
            <div className="flex flex-col items-center gap-2 rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`Kode QRIS untuk pesanan ${order.id}`}
                  width={220}
                  height={220}
                  className="rounded-[12px] border border-[var(--color-border)] bg-white p-2"
                />
              ) : (
                <div className="flex h-[220px] w-[220px] items-center justify-center rounded-[12px] border border-[var(--color-border)] bg-white px-4 text-xs text-[var(--color-text-muted)]">
                  Menyiapkan kode QRIS...
                </div>
              )}
              <p className="text-xs text-[var(--color-text-secondary)]">
                Pindai QRIS di atas dengan m-banking atau e-wallet Anda. Status
                pesanan terverifikasi otomatis.
              </p>
            </div>
          )}

          {order.expiresAt && (
            <PaymentCountdown
              expiresAt={order.expiresAt}
              initialNowIso={serverNowIso}
              onExpire={() => router.refresh()}
            />
          )}

          {showMissingPaymentLinkFallback && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-warning)]/40 bg-[var(--color-warning-bg)] p-4 text-sm text-[var(--color-text-primary)]"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold text-[var(--color-warning)]">
                  Tautan pembayaran belum terbentuk
                </p>
                <p className="leading-relaxed text-[var(--color-text-secondary)]">
                  Pesanan Anda sudah tercatat, namun tautan pembayaran belum
                  tersedia saat ini. Muat ulang halaman atau hubungi kasir atau
                  admin Patawi via WhatsApp dengan menyertakan ID pesanan{' '}
                  <strong className="tabular-nums text-[var(--color-text-primary)]">
                    {order.id}
                  </strong>
                  .
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.refresh()}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
              >
                <ArrowClockwise size={15} aria-hidden="true" />
                <span>Muat Ulang</span>
              </button>
            </div>
          )}

          <SimulatorPanel
            orderId={order.id}
            token={token}
            canSimulate={Boolean(order.canSimulate)}
            onSimulated={(updatedOrder) =>
              setOrderOverride({ base: initialOrder, next: updatedOrder })
            }
          />
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
        <section
          aria-labelledby="order-items-heading"
          className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5"
        >
          <h2
            id="order-items-heading"
            className="font-display text-lg font-bold text-[var(--color-text-primary)]"
          >
            Daftar Kopi Dipesan
          </h2>

          <ul className="divide-y divide-[var(--color-border)]">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-[var(--color-text-primary)]">
                    {item.productNameSnapshot}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {formatGrams(item.sizeGramsSnapshot)} | {item.grindProfile} |{' '}
                    <span className="tabular-nums">{item.qty} bungkus</span>
                  </p>
                  <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                    {formatRupiah(item.unitPrice)} / bungkus
                  </p>
                </div>
                <p className="text-sm font-bold tabular-nums text-[var(--color-text-primary)]">
                  {formatRupiah(item.lineTotal)}
                </p>
              </li>
            ))}
          </ul>

          <dl className="space-y-2 border-t border-[var(--color-border)] pt-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--color-text-secondary)]">Subtotal</dt>
              <dd className="font-medium tabular-nums text-[var(--color-text-primary)]">
                {formatRupiah(order.subtotal)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--color-text-secondary)]">
                Ongkos Kirim
              </dt>
              <dd className="font-medium tabular-nums text-[var(--color-text-primary)]">
                {order.shippingCost === 0
                  ? 'Gratis'
                  : formatRupiah(order.shippingCost)}
              </dd>
            </div>
            {order.discountTotal > 0 && (
              <div className="flex items-center justify-between gap-2 text-[var(--color-text-accent)]">
                <dt>Diskon</dt>
                <dd className="font-medium tabular-nums">
                  -{formatRupiah(order.discountTotal)}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5 text-base font-bold">
              <dt className="text-[var(--color-text-primary)]">Total Bayar</dt>
              <dd className="tabular-nums text-[var(--color-text-primary)]">
                {formatRupiah(order.grandTotal)}
              </dd>
            </div>
          </dl>
        </section>

        <aside className="space-y-4">
          <section
            aria-labelledby="order-shipping-heading"
            className="space-y-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5"
          >
            <h2
              id="order-shipping-heading"
              className="font-display text-lg font-bold text-[var(--color-text-primary)]"
            >
              Penerima & Pengiriman
            </h2>
            <dl className="space-y-2.5 text-sm">
              <div>
                <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                  Nama Penerima
                </dt>
                <dd className="font-semibold text-[var(--color-text-primary)]">
                  {order.customerName}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                  Nomor WhatsApp
                </dt>
                <dd className="font-medium tabular-nums text-[var(--color-text-primary)]">
                  {order.customerWa}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                  Metode Pengiriman
                </dt>
                <dd className="font-medium text-[var(--color-text-primary)]">
                  {SHIPPING_LABELS[order.shippingMethod]}
                  {order.shippingAreaCode ? ` (${order.shippingAreaCode})` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                  {order.shippingMethod === 'self_pickup'
                    ? 'Lokasi Pengambilan'
                    : 'Alamat Tujuan'}
                </dt>
                <dd className="leading-relaxed text-[var(--color-text-primary)]">
                  {order.shippingMethod === 'self_pickup'
                    ? STORE_ADDRESS
                    : order.shippingAddress || '-'}
                </dd>
              </div>
              {order.shippingMethod === 'self_pickup' &&
                order.paymentStatus === 'paid' &&
                order.pickupPin && (
                  <div>
                    <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                      PIN Pengambilan
                    </dt>
                    <dd className="mt-1 inline-block rounded-[8px] border border-[var(--color-border)] bg-white px-3 py-1 font-mono text-base font-bold tracking-[0.2em] tabular-nums text-[var(--color-text-primary)]">
                      {order.pickupPin}
                    </dd>
                  </div>
                )}
              {(order.courierName || order.trackingNumber) && (
                <div>
                  <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                    Kurir & Nomor Resi
                  </dt>
                  <dd className="font-semibold tabular-nums text-[var(--color-text-primary)]">
                    {[order.courierName, order.trackingNumber]
                      .filter(Boolean)
                      .join(' - ')}
                  </dd>
                </div>
              )}
              {order.note && (
                <div>
                  <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                    Catatan Pesanan
                  </dt>
                  <dd className="leading-relaxed text-[var(--color-text-primary)]">
                    {order.note}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {order.statusLogs && order.statusLogs.length > 0 && (
            <section
              aria-labelledby="order-logs-heading"
              className="space-y-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5"
            >
              <h2
                id="order-logs-heading"
                className="font-display text-base font-bold text-[var(--color-text-primary)]"
              >
                Riwayat Status
              </h2>
              <ol className="space-y-2.5 text-xs">
                {order.statusLogs.map((log) => (
                  <li
                    key={log.id}
                    className="border-l-2 border-[var(--color-border)] pl-3"
                  >
                    <p className="font-semibold text-[var(--color-text-primary)]">
                      {log.toStatus}
                    </p>
                    {log.note && (
                      <p className="mt-0.5 text-[var(--color-text-secondary)]">
                        {log.note}
                      </p>
                    )}
                    <p className="mt-0.5 tabular-nums text-[var(--color-text-secondary)]">
                      {formatOrderDateTime(log.createdAt)} WIB
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </aside>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
        <Link
          href="/?tab=catalog"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
        >
          Kembali ke Katalog
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/?tab=tracking"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-medium text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
          >
            <MagnifyingGlass size={16} aria-hidden="true" />
            <span>Cari Pesanan Lain</span>
          </Link>
          <Link
            href="/?tab=profile"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-secondary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-secondary-fg)] transition-colors duration-150 hover:bg-[var(--color-bg-anchor-deep)]"
          >
            Riwayat Akun
          </Link>
        </div>
      </div>
    </div>
  );
}
