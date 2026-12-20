'use client';

import React, { useEffect, useState } from 'react';
import {
  Bike,
  Clock,
  FileDown,
  Navigation,
  RefreshCw,
  RotateCcw,
  Store,
  Check,
  QrCode,
} from 'lucide-react';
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
    products,
    addToCart,
    setActiveTab,
    showToast,
  } = useBrewSpace();

  const [invoiceOrder, setInvoiceOrder] = useState<BrewOrderView | null>(null);
  const [payOrder, setPayOrder] = useState<BrewOrderView | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Live poll every 10s while TrackingView is active and tab is visible.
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

  const handleReorder = (order: BrewOrderView) => {
    const first = order.items[0];
    const prod =
      (first && products.find((p) => p.id === first.productId)) || products[0];
    if (!prod) {
      setActiveTab('catalog');
      return;
    }
    addToCart(prod, '200g', 'whole', 1, `Pesan ulang dari #${order.orderNumber}`);
    setActiveTab('cart');
  };

  const activeOrders = orders.filter(
    (o) => o.dbStatus !== 'Selesai' && o.dbStatus !== 'Dibatalkan' && o.dbStatus !== 'Kedaluwarsa',
  );

  return (
    <div className="pb-24 pt-4 px-4 sm:px-6 bg-[#FAF7F2] min-h-full space-y-5 font-sans">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#865225]" />
          <h3 className="font-serif text-[18px] font-bold text-[#26160F]">
            Pesanan &amp; Pelacakan Live
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleManualRefresh}
            className="min-h-[36px] px-2.5 py-1 rounded-full bg-white border border-[#ECE4DA] text-xs font-semibold text-[#5C4D46] hover:text-[#26160F] flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            Segarkan
          </button>
          <span className="text-[11px] font-bold bg-[#FDF3EB] text-[#865225] px-3 py-1 rounded-full border border-[#FDB882]/40">
            {activeOrders.length} AKTIF
          </span>
        </div>
      </div>

      {orders.length === 0 ? (
        <div className="bg-white rounded-[24px] border border-[#ECE4DA] p-8 text-center space-y-3 depth-card rim-light">
          <Clock className="w-10 h-10 text-[#C86826] mx-auto opacity-80" />
          <h4 className="font-serif text-base font-bold text-[#26160F]">
            Belum Ada Pesanan Aktif
          </h4>
          <p className="text-xs text-[#75645C] max-w-xs mx-auto">
            Pesanan kopi yang Anda buat akan tampil di sini lengkap dengan
            tahapan sangrai, PIN pick-up, dan status pengantaran kurir.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className="min-h-[44px] bg-[#26160F] hover:bg-[#C86826] text-white px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer"
          >
            Mulai Belanja Kopi
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {orders.map((order) => (
            <div
              key={order.id}
              className="bg-white rounded-[24px] border border-[#ECE4DA] depth-card rim-light shadow-[0_4px_16px_rgba(22,12,7,0.06)] overflow-hidden"
            >
              {/* Header */}
              <div className="p-3 bg-[#FAF7F2] border-b border-[#ECE4DA] flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-[#75645C] tracking-wider uppercase block">
                    {order.type === 'pickup'
                      ? 'PICK UP ROASTERY PURWOKERTO UTARA'
                      : order.courierService === 'jne_yes'
                        ? 'JNE YES DELIVERY'
                        : order.courierService === 'jne_reg'
                          ? 'JNE REGULAR'
                          : 'GOSEND INSTANT DELIVERY'}
                  </span>
                  <span className="font-serif text-[17px] font-bold text-[#26160F]">
                    #{order.orderNumber}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 bg-[#865225] text-white px-3 py-1.5 rounded-full text-[11px] font-bold shadow-xs">
                  {order.type === 'pickup' ? (
                    <Store className="w-3.5 h-3.5 text-[#FDB882]" />
                  ) : (
                    <Bike className="w-3.5 h-3.5 text-[#FDB882]" />
                  )}
                  <span>{order.dbStatus}</span>
                </div>
              </div>

              <div className="p-3 space-y-4">
                {/* Unpaid QRIS banner */}
                {order.dbStatus === 'Menunggu Pembayaran' && (
                  <div className="bg-[#FDF3EB] border border-[#FDB882]/60 rounded-[12px] p-3 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold text-[#865225] block">
                        Menunggu Pembayaran QRIS
                      </span>
                      <span className="text-[11px] text-[#5C4D46]">
                        Total: Rp {order.total.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPayOrder(order)}
                      className="min-h-[40px] bg-[#26160F] hover:bg-[#C86826] text-white px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <QrCode className="w-3.5 h-3.5 text-[#FDB882]" />
                      Bayar QRIS
                    </button>
                  </div>
                )}

                {/* Pickup PIN card */}
                {order.type === 'pickup' && order.pickupPin && (
                  <div className="bg-[#26160F] text-white rounded-[12px] p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#FDB882] block">
                        PIN Pengambilan Barista
                      </span>
                      <p className="text-xs text-[#D9CEC5] mt-0.5">
                        {order.pickupLocation?.name}
                      </p>
                    </div>
                    <span className="font-mono text-xl font-bold tracking-widest bg-white text-[#26160F] px-3.5 py-1.5 rounded-[8px]">
                      {order.pickupPin}
                    </span>
                  </div>
                )}

                {/* Live Map Preview for Delivery */}
                {order.type === 'delivery' && order.isPaymentVerified && (
                  <div className="relative h-36 rounded-[12px] overflow-hidden border border-[#ECE4DA] shadow-inner bg-[#E5E3DF]">
                    <img
                      src="/assets/048b7.png"
                      alt="Peta Pengantaran"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 bg-[#160C07]/90 text-white px-2.5 py-1 rounded-full text-[10px] font-bold border border-white/10">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>{order.readyForDelivery ? 'Dikirim Kurir' : 'Di Roastery'}</span>
                    </div>
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 bg-[#160C07]/90 backdrop-blur-md rounded-xl p-2 flex items-center justify-between text-white text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <Navigation className="w-3.5 h-3.5 text-[#FDB882] shrink-0" />
                        <span className="truncate font-semibold">
                          {order.address}
                        </span>
                      </div>
                      {order.trackingCode && (
                        <span className="font-mono text-[10px] text-[#FDB882] shrink-0 ml-2">
                          {order.trackingCode}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* 6-Step Progress Timeline */}
                <div className="pt-2 border-t border-[#F4EFE9]">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-serif text-[15px] font-bold text-[#26160F]">
                      Tahapan Pesanan
                    </h4>
                    <span className="text-[11px] text-[#75645C] font-semibold">
                      {order.date}
                    </span>
                  </div>

                  <div className="space-y-3 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#ECE4DA]">
                    {order.steps.map((step) => {
                      const isCompleted = step.status === 'completed';
                      const isCurrent = step.status === 'current';
                      return (
                        <div
                          key={step.id}
                          className="relative flex items-start gap-3 pl-1"
                        >
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 z-10 ${
                              isCompleted
                                ? 'bg-[#865225] text-white shadow-xs'
                                : isCurrent
                                  ? 'bg-[#C86826] text-white ring-4 ring-[#FDF3EB] shadow-xs'
                                  : 'bg-[#EFE8E0] text-[#75645C]'
                            }`}
                          >
                            {isCompleted ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <span className="text-[9px] font-bold">
                                {step.id}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs font-bold ${
                                  isCurrent || isCompleted
                                    ? 'text-[#26160F]'
                                    : 'text-[#75645C]'
                                }`}
                              >
                                {step.title}
                              </span>
                              <span className="text-[10px] text-[#75645C] shrink-0">
                                {step.time}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#75645C] leading-snug">
                              {step.subtitle}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="pt-3 border-t border-[#F4EFE9] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setInvoiceOrder(order)}
                    className="min-h-[40px] flex-1 bg-[#FAF7F2] hover:bg-[#EFE8E0] text-[#26160F] border border-[#ECE4DA] rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5 text-[#C86826]" />
                    Lihat Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReorder(order)}
                    className="min-h-[40px] flex-1 bg-[#26160F] hover:bg-[#C86826] text-white rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#FDB882]" />
                    Pesan Lagi
                  </button>
                </div>
              </div>
            </div>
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
