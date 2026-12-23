'use client';

import React, { useEffect, useState } from 'react';
import {
  Bicycle,
  Clock,
  FileArrowDown,
  MapPin,
  ArrowsClockwise,
  ArrowCounterClockwise,
  Storefront,
  Check,
  QrCode,
  MagnifyingGlass,
} from '@phosphor-icons/react';
import { useRouter } from 'next/navigation';
import {
  useBrewSpace,
  type BrewOrderView,
} from '@/context/BrewSpaceProvider';
import { InvoiceModal } from './InvoiceModal';
import { QRISPaymentModal } from './QRISPaymentModal';

export const TrackingView: React.FC = () => {
  const {
    orders,
    refreshOrders,
    reorderOrder,
    setActiveTab,
    showToast,
  } = useBrewSpace();

  const router = useRouter();
  const [invoiceOrder, setInvoiceOrder] = useState<BrewOrderView | null>(null);
  const [payOrder, setPayOrder] = useState<BrewOrderView | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showLookup, setShowLookup] = useState(false);
  const [lookupOrderId, setLookupOrderId] = useState('');
  const [lookupToken, setLookupToken] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefillOrderId = new URLSearchParams(window.location.search).get(
      'orderId',
    );
    if (!prefillOrderId?.trim()) return;
    const timer = window.setTimeout(() => {
      setLookupOrderId(prefillOrderId.trim());
      setShowLookup(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    const id = lookupOrderId.trim().toUpperCase();
    const token = lookupToken.trim();
    if (!id || !token) {
      setLookupError('Masukkan ID pesanan dan token pelacakan terlebih dahulu.');
      return;
    }
    setLookupBusy(true);
    try {
      const res = await fetch('/api/orders/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: id, token }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setLookupError(
          json.error || 'Pesanan tidak ditemukan atau token tidak valid.',
        );
        return;
      }
      router.push(
        `/orders/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`,
      );
    } catch {
      setLookupError('Gagal menghubungi server. Periksa koneksi Anda.');
    } finally {
      setLookupBusy(false);
    }
  };

  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void refreshOrders();
    }, 10000);
    return () => clearInterval(id);
  }, [refreshOrders]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await refreshOrders();
    setRefreshing(false);
    showToast('Status pesanan diperbarui.');
  };

  const activeOrders = orders.filter(
    (o) =>
      o.dbStatus !== 'Selesai' &&
      o.dbStatus !== 'Dibatalkan' &&
      o.dbStatus !== 'Kedaluwarsa',
  );

  return (
    <div className="px-4 sm:px-6 pt-5 pb-8 space-y-5 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)]">
            Pesanan &amp; Pelacakan
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-0.5 tabular-nums text-pretty">
            {activeOrders.length} pesanan aktif · Refresh otomatis tiap{' '}
            <span className="whitespace-nowrap">10{'\u00A0'}detik</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLookupError(null);
              setShowLookup((v) => !v);
            }}
            aria-expanded={showLookup}
            className="min-h-[44px] px-4 rounded-full ptw-btn-surface text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <MagnifyingGlass className="w-4 h-4" aria-hidden="true" />
            <span>Lacak dengan Token</span>
          </button>
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing}
            className="min-h-[44px] px-4 rounded-full ptw-btn-surface text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowsClockwise
              className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{refreshing ? 'Menyegarkan...' : 'Segarkan Status'}</span>
          </button>
        </div>
      </div>

      {showLookup && (
        <form
          onSubmit={(e) => void handleLookupSubmit(e)}
          className="ptw-surface-card rounded-[20px] p-4 sm:p-5 space-y-3"
        >
          <div className="space-y-0.5">
            <h2 className="font-serif text-base font-bold text-[var(--color-text-primary)]">
              Lacak Pesanan dari Perangkat Lain
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Masukkan ID pesanan dan token akses dari email invoice Anda.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={lookupOrderId}
              onChange={(e) => setLookupOrderId(e.target.value)}
              placeholder="ID Pesanan (contoh: PTW-20261222-...)"
              aria-label="ID Pesanan"
              className="min-h-[44px] w-full bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
            />
            <input
              type="text"
              value={lookupToken}
              onChange={(e) => setLookupToken(e.target.value)}
              placeholder="Token pelacakan"
              aria-label="Token pelacakan"
              className="min-h-[44px] w-full bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
            />
          </div>
          {lookupError && (
            <p
              role="alert"
              className="text-xs font-medium text-[var(--color-danger)] bg-[var(--color-danger-bg)] px-3 py-2 rounded-[10px]"
            >
              {lookupError}
            </p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={lookupBusy}
              className="min-h-[44px] px-5 rounded-full ptw-btn-espresso text-xs font-semibold disabled:opacity-60"
            >
              {lookupBusy ? 'Mencari...' : 'Cari Pesanan'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowLookup(false);
                setLookupError(null);
              }}
              className="min-h-[44px] px-4 rounded-full ptw-btn-surface text-xs font-semibold"
            >
              Tutup
            </button>
          </div>
        </form>
      )}

      {orders.length === 0 ? (
        <div className="ptw-surface-card rounded-[24px] p-10 text-center space-y-3">
          <Clock
            className="w-10 h-10 text-[var(--color-text-accent)] mx-auto"
            aria-hidden="true"
          />
          <h2 className="font-serif text-lg font-bold text-[var(--color-text-primary)]">
            Belum Ada Pesanan Aktif
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)] max-w-md mx-auto">
            Pesanan kopi yang Anda buat akan tampil di sini lengkap dengan
            tahapan sangrai, PIN pengambilan, dan status pengantaran.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className="min-h-[44px] px-6 rounded-full ptw-btn-terracotta text-sm font-semibold"
          >
            Mulai Belanja Kopi
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {orders.map((order) => (
            <article
              key={order.id}
              className="ptw-surface-card rounded-[24px] overflow-hidden"
            >
              <div className="p-4 bg-[var(--color-bg-soft)] border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-[var(--color-text-muted)] block">
                    {order.type === 'pickup'
                      ? 'Pick Up Outlet Purwokerto Utara'
                      : order.courierService === 'jne_yes'
                        ? 'JNE YES (Next Day)'
                        : order.courierService === 'jne_reg'
                          ? 'JNE Regular / SiCepat'
                          : 'Kurir In-House Patawi'}
                  </span>
                  <span className="text-base font-bold text-[var(--color-text-primary)] tabular-nums">
                    #{order.orderNumber}
                  </span>
                </div>

                <span className="inline-flex items-center gap-1.5 bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)] px-3 py-1.5 rounded-full text-xs font-semibold">
                  {order.type === 'pickup' ? (
                    <Storefront className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Bicycle className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{order.dbStatus}</span>
                </span>
              </div>

              <div className="p-4 space-y-4">
                {order.dbStatus === 'Menunggu Pembayaran' && (
                  <div className="bg-[#FDF3EB] border border-[#E6B88A] rounded-[12px] p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold text-[var(--color-text-accent)] block">
                        Menunggu Pembayaran
                      </span>
                      <span className="text-sm font-semibold text-[var(--color-text-primary)] tabular-nums">
                        Total: Rp {order.total.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPayOrder(order)}
                      className="min-h-[44px] px-4 rounded-full ptw-btn-espresso text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <QrCode className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
                      <span>Bayar Sekarang</span>
                    </button>
                  </div>
                )}

                {/* Gate Pickup PIN strictly behind verified payment */}
                {order.type === 'pickup' &&
                  order.isPaymentVerified &&
                  order.pickupPin && (
                    <div className="bg-[var(--color-bg-anchor)] text-white rounded-[12px] p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-bold uppercase tracking-wide text-[var(--ptw-crema-300)] block">
                          PIN Pengambilan
                        </span>
                        <p className="text-xs text-[#EFE4DA] mt-0.5">
                          {order.pickupLocation?.name || 'Patawi Coffee Roastery'}
                        </p>
                      </div>
                      <span className="shrink-0 whitespace-nowrap tabular-nums text-center font-mono text-lg sm:text-xl font-bold tracking-[0.2em] bg-white text-[var(--color-text-primary)] px-3.5 py-1.5 rounded-[8px]">
                        {order.pickupPin}
                      </span>
                    </div>
                  )}

                {/* Honest Delivery Info Card (no fake live map) */}
                {order.type === 'delivery' && order.isPaymentVerified && (
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg-soft)] p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--color-text-primary)] inline-flex items-center gap-1.5">
                        <MapPin
                          className="w-3.5 h-3.5 text-[var(--color-text-accent)]"
                          aria-hidden="true"
                        />
                        Alamat Pengiriman
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[var(--color-success-bg)] text-[var(--color-success)] text-xs font-semibold">
                        {order.readyForDelivery ? 'Dikirim Kurir' : 'Di Roastery'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                      {order.address}
                    </p>
                    {order.trackingCode && (
                      <p className="text-xs font-semibold text-[var(--color-text-primary)] tabular-nums pt-1">
                        Resi:{' '}
                        <span className="font-mono text-[var(--color-text-accent)]">
                          {order.trackingCode}
                        </span>
                      </p>
                    )}
                    {order.courier?.name && (
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Kurir: {order.courier.name}
                      </p>
                    )}
                  </div>
                )}

                {/* Progress Timeline */}
                <div className="pt-2 border-t border-[var(--color-border)]">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h2 className="font-serif text-base font-bold text-[var(--color-text-primary)]">
                      Tahapan Pesanan
                    </h2>
                    <span className="text-xs text-[var(--color-text-muted)] tabular-nums">
                      {order.date}
                    </span>
                  </div>

                  <ol className="space-y-3 relative">
                    {order.steps.map((step, idx) => {
                      const isCompleted = step.status === 'completed';
                      const isCurrent = step.status === 'current';
                      const isLast = idx === order.steps.length - 1;
                      return (
                        <li
                          key={step.id}
                          className="relative flex items-start gap-3"
                        >
                          {!isLast && (
                            <span
                              aria-hidden="true"
                              className="absolute left-[13.5px] top-7 bottom-[-12px] w-px bg-[var(--color-border-strong)]"
                            />
                          )}
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 z-10 text-xs font-bold tabular-nums ${
                              isCompleted
                                ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)]'
                                : isCurrent
                                  ? 'bg-[var(--color-accent)] text-white ring-4 ring-[#FDF3EB]'
                                  : 'bg-[var(--color-bg-oat)] text-[var(--color-text-muted)]'
                            }`}
                          >
                            {isCompleted ? (
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              step.id
                            )}
                          </div>
                          <div className="flex-1 min-w-0 pt-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs font-bold ${
                                  isCurrent || isCompleted
                                    ? 'text-[var(--color-text-primary)]'
                                    : 'text-[var(--color-text-muted)]'
                                }`}
                              >
                                {step.title}
                              </span>
                              <span className="text-xs text-[var(--color-text-muted)] shrink-0 tabular-nums">
                                {step.time}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--color-text-secondary)] leading-snug mt-0.5">
                              {step.subtitle}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>

                {/* Footer Actions */}
                <div className="pt-3 border-t border-[var(--color-border)] flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setInvoiceOrder(order)}
                    className="min-h-[44px] flex-1 ptw-btn-surface rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <FileArrowDown
                      className="w-4 h-4 text-[var(--color-text-accent)]"
                      aria-hidden="true"
                    />
                    <span>Lihat Invoice</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => reorderOrder(order)}
                    className="min-h-[44px] flex-1 ptw-btn-espresso rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <ArrowCounterClockwise
                      className="w-4 h-4 text-[var(--ptw-crema-300)]"
                      aria-hidden="true"
                    />
                    <span>Pesan Lagi</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {invoiceOrder && (
        <InvoiceModal
          order={invoiceOrder}
          onClose={() => setInvoiceOrder(null)}
        />
      )}

      {payOrder && (
        <QRISPaymentModal
          order={payOrder}
          accessToken={payOrder.accessToken ?? null}
          onSuccess={() => {
            setPayOrder(null);
            void refreshOrders();
          }}
          onClose={() => setPayOrder(null)}
        />
      )}
    </div>
  );
};
