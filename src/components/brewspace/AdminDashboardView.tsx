'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  Plus,
  Tag,
  Edit3,
  CheckCircle2,
  Bike,
  Package,
  MapPin,
  Phone,
  BarChart3,
  ClipboardList,
  User,
  Sparkles,
  Award,
} from 'lucide-react';
import {
  mapOrderDetailToBrew,
  mapProductDtoToBrew,
  type BrewCoffeeProduct,
  type BrewOrderView,
} from '@/context/BrewSpaceProvider';
import type {
  AdminReportsResponse,
  OrderDetail,
  ProductDto,
  StoreStatusDto,
  UserProfileDto,
} from '@/lib/types/domain';
import { ProductManagementModal } from './ProductManagementModal';
import { VoucherManagementModal } from './VoucherManagementModal';

type AdminTab = 'queue' | 'inventory' | 'reports' | 'profile';

interface AdminDashboardViewProps {
  actor: UserProfileDto;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  actor,
}) => {
  const [adminTab, setAdminTab] = useState<AdminTab>('queue');
  const [orders, setOrders] = useState<BrewOrderView[]>([]);
  const [products, setProducts] = useState<BrewCoffeeProduct[]>([]);
  const [reports, setReports] = useState<AdminReportsResponse | null>(null);
  const [storeStatus, setStoreStatus] = useState<StoreStatusDto | null>(null);
  const [activeVouchersCount, setActiveVouchersCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [showProductModal, setShowProductModal] = useState(false);
  const [productToEdit, setProductToEdit] =
    useState<BrewCoffeeProduct | null>(null);
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [ordersRes, productsRes, reportsRes, vouchersRes, settingsRes] =
        await Promise.all([
          fetch('/api/admin/orders?limit=50', { cache: 'no-store' }),
          fetch('/api/admin/products', { cache: 'no-store' }),
          fetch('/api/admin/reports', { cache: 'no-store' }),
          fetch('/api/admin/vouchers', { cache: 'no-store' }),
          fetch('/api/admin/settings', { cache: 'no-store' }),
        ]);

      let mappedProducts: BrewCoffeeProduct[] = [];
      if (productsRes.ok) {
        const pJson = (await productsRes.json()) as { products?: ProductDto[] };
        mappedProducts = (pJson.products ?? []).map((p) =>
          mapProductDtoToBrew(p, false),
        );
        setProducts(mappedProducts);
      }

      const prodMap = new Map(mappedProducts.map((p) => [p.id, p]));
      if (ordersRes.ok) {
        const oJson = (await ordersRes.json()) as { items?: OrderDetail[] };
        setOrders(
          (oJson.items ?? []).map((o) => mapOrderDetailToBrew(o, prodMap)),
        );
      }

      if (reportsRes.ok) {
        setReports((await reportsRes.json()) as AdminReportsResponse);
      }

      if (vouchersRes.ok) {
        const vJson = (await vouchersRes.json()) as {
          vouchers?: Array<{ isActive: boolean }>;
        };
        setActiveVouchersCount(
          (vJson.vouchers ?? []).filter((v) => v.isActive).length,
        );
      }

      if (settingsRes.ok) {
        const sJson = (await settingsRes.json()) as {
          storeStatus?: StoreStatusDto;
        };
        if (sJson.storeStatus) setStoreStatus(sJson.storeStatus);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadAll();
    }, 12000);
    return () => clearInterval(id);
  }, [loadAll]);

  const handleAdvanceStatus = async (order: BrewOrderView) => {
    const nextDbStatus =
      order.dbStatus === 'Baru'
        ? 'Diproses'
        : order.dbStatus === 'Diproses' && order.type === 'pickup'
          ? 'Siap Diambil'
          : order.dbStatus === 'Siap Diambil'
            ? 'Selesai'
            : null;

    if (!nextDbStatus) {
      showToast('Gunakan tombol Serahkan ke Kurir DO untuk pesanan pengantaran.');
      return;
    }

    const res = await fetch(
      `/api/admin/orders/${encodeURIComponent(order.id)}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextDbStatus,
          note: `Diperbarui dari Konsol Roastery ke ${nextDbStatus}`,
        }),
      },
    );
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      showToast(json.error || 'Gagal memajukan tahap pesanan.');
      return;
    }
    showToast(`Pesanan #${order.orderNumber} masuk tahap ${nextDbStatus}.`);
    await loadAll();
  };

  const handleHandoverToCourier = async (order: BrewOrderView) => {
    const res = await fetch(
      `/api/admin/orders/${encodeURIComponent(order.id)}/handover`,
      { method: 'POST' },
    );
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      showToast(json.error || 'Gagal menyerahkan pesanan ke kurir DO.');
      return;
    }
    showToast(
      `Pesanan #${order.orderNumber} berhasil disahkan & diteruskan ke Kurir DO!`,
    );
    await loadAll();
  };

  const handleQuickRestock = async (product: BrewCoffeeProduct) => {
    const targetVariant =
      [...product.variants]
        .filter((v) => v.isActive)
        .sort((a, b) => a.sizeGrams - b.sizeGrams)[0] ?? product.variants[0];
    if (!targetVariant) return;

    const deltaPacks = Math.max(1, Math.round(5000 / targetVariant.sizeGrams));
    if (
      !window.confirm(
        `Tambah stok "${product.name}" (${targetVariant.sizeGrams}g) sebanyak +${deltaPacks} pack (~5 kg)?`,
      )
    ) {
      return;
    }
    const res = await fetch(
      `/api/admin/variants/${encodeURIComponent(targetVariant.id)}/stock`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          delta: deltaPacks,
          reason: 'admin_adjust',
          note: `Quick restock +5 kg via Roastery Console`,
        }),
      },
    );
    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      showToast(err.error || 'Gagal restock produk.');
      return;
    }
    showToast(`Stok ${product.name} ditambah +5 kg.`);
    await loadAll();
  };

  const handleToggleStoreOpen = async () => {
    if (!storeStatus) return;
    const nextOpen = !storeStatus.is_open;
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storeStatus: {
          is_open: nextOpen,
          closed_message: storeStatus.closed_message,
        },
      }),
    });
    if (res.ok) {
      setStoreStatus({ ...storeStatus, is_open: nextOpen });
      showToast(
        nextOpen
          ? 'Toko dibuka kembali untuk pesanan.'
          : 'Toko ditutup sementara.',
      );
    }
  };

  const maxDailyRevenue = Math.max(
    1,
    ...(reports?.weeklyRevenue.map((d) => d.revenue) ?? [1]),
  );

  return (
    <div className="pb-12 space-y-5 font-sans">
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-[#26160F] text-[#FAF7F2] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xl border border-[#382015] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#FDB882]" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 1. Admin Roastery Header */}
      <div className="depth-card-dark rim-light-dark text-white rounded-3xl p-5 sm:p-6 border border-[#382015] shadow-warm-card-dark">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full animate-pulse ${
                storeStatus?.is_open === false ? 'bg-red-400' : 'bg-emerald-400'
              }`}
            />
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#FDB882]">
              ROASTERY STATION ADMIN
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowVoucherModal(true)}
              className="min-h-[40px] flex items-center gap-1.5 text-xs font-bold bg-[#C86826] hover:bg-[#D47A33] text-white px-3.5 py-2 rounded-full transition-colors cursor-pointer shadow-xs border border-[#E08A44]/40"
            >
              <Tag className="w-3.5 h-3.5 text-[#FDB882]" /> Kelola Promo
            </button>
            <Link
              href="/delivery"
              className="min-h-[40px] flex items-center gap-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-[#FDB882] px-3.5 py-2 rounded-full transition-colors border border-white/10"
            >
              <Bike className="w-3.5 h-3.5" /> Portal Kurir
            </Link>
            <Link
              href="/"
              className="min-h-[40px] flex items-center text-xs font-semibold bg-white/10 hover:bg-white/20 text-[#D9CEC5] px-3.5 py-2 rounded-full transition-colors border border-white/10"
            >
              Mode Belanja &gt;
            </Link>
          </div>
        </div>

        <h3 className="font-serif text-[22px] font-bold text-white mt-3">
          Patawi Coffee Roastery Purwokerto Utara
        </h3>
        <p className="text-xs text-[#D9CEC5] mt-1 leading-relaxed">
          Stasiun sangrai artisanal, manajemen antrean batch, kurasi green bean,
          dan gerbang serah terima kurir DO.
        </p>

        <div className="grid grid-cols-3 gap-2.5 mt-4 pt-3.5 border-t border-white/10 text-center">
          <div className="bg-white/5 p-3 rounded-2xl border border-white/10">
            <span className="text-[10px] text-[#D9CEC5] block font-medium">
              Total Antrean
            </span>
            <span className="font-serif text-[17px] font-bold text-white mt-0.5 block">
              {orders.length} Batch
            </span>
          </div>
          <div className="bg-white/5 p-3 rounded-2xl border border-white/10">
            <span className="text-[10px] text-[#D9CEC5] block font-medium">
              Biji Kopi Aktif
            </span>
            <span className="font-serif text-[17px] font-bold text-[#FDB882] mt-0.5 block">
              {products.length} Varian
            </span>
          </div>
          <div className="bg-white/5 p-3 rounded-2xl border border-white/10">
            <span className="text-[10px] text-[#D9CEC5] block font-medium">
              Promo Aktif
            </span>
            <span className="font-serif text-[17px] font-bold text-emerald-400 mt-0.5 block">
              {activeVouchersCount} Kupon
            </span>
          </div>
        </div>
      </div>

      {/* Responsive Sub-Navigation Bar */}
      <div className="bg-white p-1.5 rounded-2xl border border-[#ECE4DA] grid grid-cols-4 gap-1.5 shadow-2xs">
        {[
          { id: 'queue' as AdminTab, label: 'Antrean', icon: ClipboardList },
          { id: 'inventory' as AdminTab, label: 'Stok Biji', icon: Package },
          { id: 'reports' as AdminTab, label: 'Laporan', icon: BarChart3 },
          { id: 'profile' as AdminTab, label: 'Roaster', icon: User },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = adminTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAdminTab(tab.id)}
              className={`min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                active
                  ? 'bg-[#26160F] text-[#FDB882] shadow-xs'
                  : 'text-[#5C4D46] hover:bg-[#FAF7F2]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ANTREAN PESANAN */}
      {adminTab === 'queue' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h4 className="font-serif text-[18px] font-bold text-[#26160F]">
                Antrean Produksi &amp; Handover Kurir
              </h4>
              <span className="w-2 h-2 rounded-full bg-[#C86826]" />
            </div>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="text-xs font-bold text-[#865225] bg-[#FDF3EB] px-3 py-1 rounded-full border border-[#FDB882]/40 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> {orders.length} Pesanan
            </button>
          </div>

          {!loading && orders.length === 0 && (
            <div className="depth-card rim-light bg-white rounded-3xl p-8 border border-[#ECE4DA] text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto opacity-80" />
              <h4 className="font-serif text-base font-bold text-[#26160F]">
                Tidak Ada Antrean Produksi Aktif
              </h4>
              <p className="text-xs text-[#75645C] max-w-xs mx-auto">
                Menunggu pesanan baru dari pelanggan.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {orders.map((order) => {
              const currentStep = order.steps[order.currentStepIndex];
              const isComplete = order.dbStatus === 'Selesai';
              const isReadyForHandover =
                order.type === 'delivery' &&
                order.isPaymentVerified &&
                order.dbStatus === 'Diproses' &&
                !order.readyForDelivery;

              return (
                <div
                  key={order.id}
                  className="depth-card rim-light bg-white rounded-3xl border border-[#ECE4DA] p-5 shadow-warm-card space-y-4"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-[#F4EFE9] pb-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-serif text-[17px] font-bold text-[#26160F] whitespace-nowrap">
                          #{order.orderNumber}
                        </span>
                        <span className="text-[10px] font-bold bg-[#EFE8E0] text-[#865225] px-2.5 py-0.5 rounded-md whitespace-nowrap">
                          {order.type === 'delivery'
                            ? `Delivery (${order.courierService})`
                            : 'Pick Up Purwokerto Utara'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-[#FDF3EB] text-[#C86826] border border-[#FDB882]/40 px-2.5 py-0.5 rounded-md whitespace-nowrap">
                          {order.dbStatus}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#75645C] mt-1 space-y-0.5">
                        <div>
                          Pemesan:{' '}
                          <strong className="text-[#26160F]">
                            {order.customerInfo.name}
                          </strong>{' '}
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#FAF7F2] border border-[#ECE4DA] text-[#865225] font-semibold">
                            {order.raw.isMemberPricing ? 'Member' : 'Tamu'}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-[#75645C] flex items-center gap-1">
                          <Phone className="w-3 h-3 text-[#865225]" />
                          <span>{order.customerInfo.phone}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border shadow-2xs ${
                          order.isPaymentVerified
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        {order.isPaymentVerified ? 'Lunas QRIS' : 'Belum Bayar'}
                      </span>
                      <span className="font-serif text-[14px] font-bold text-[#26160F] block mt-1">
                        Rp {order.total.toLocaleString('id-ID')}
                      </span>
                    </div>
                  </div>

                  <div className="bg-[#FAF7F2] p-3.5 rounded-2xl border border-[#ECE4DA] space-y-2 text-xs">
                    {order.items.map((it) => (
                      <div
                        key={it.id}
                        className="flex justify-between items-center text-[#5C4D46]"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-semibold text-[#26160F] block truncate">
                            {it.quantity}x {it.name}
                          </span>
                          <span className="text-[10px] text-[#75645C] block">
                            {it.weightLabel} • {it.grindLabel}
                          </span>
                        </div>
                        <span className="font-serif font-bold text-[#865225] whitespace-nowrap">
                          Rp {(it.price * it.quantity).toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
                    {order.address && (
                      <div className="pt-2 border-t border-[#ECE4DA] text-[11px] text-[#75645C] flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#C86826] shrink-0 mt-0.5" />
                        <span>{order.address}</span>
                      </div>
                    )}
                  </div>

                  <div className="bg-[#FAF7F2] p-3 rounded-2xl border border-[#ECE4DA]">
                    <div className="flex items-center justify-between text-[10.5px] text-[#75645C] font-semibold mb-2">
                      <span>Progres ({order.currentStepIndex + 1}/6)</span>
                      <span className="text-[#C86826] font-bold">
                        {currentStep?.title || order.dbStatus}
                      </span>
                    </div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {order.steps.map((st) => (
                        <div
                          key={st.id}
                          className={`h-2 rounded-full ${
                            st.status === 'completed'
                              ? 'bg-[#C86826]'
                              : st.status === 'current'
                                ? 'bg-[#FDB882] ring-2 ring-[#C86826]'
                                : 'bg-[#ECE4DA]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    {isReadyForHandover && (
                      <button
                        type="button"
                        onClick={() => void handleHandoverToCourier(order)}
                        className="min-h-[48px] w-full flex items-center justify-center gap-2.5 bg-[#C86826] hover:bg-[#D47A33] text-white py-3 px-4 rounded-2xl font-bold text-xs shadow-md transition-all cursor-pointer active:scale-[0.98]"
                      >
                        <Bike className="w-4 h-4 text-[#FDB882]" />
                        Serahkan ke Kurir DO (Siap Diantar)
                      </button>
                    )}

                    {!isComplete &&
                      !isReadyForHandover &&
                      (order.dbStatus === 'Baru' ||
                        (order.dbStatus === 'Diproses' &&
                          order.type === 'pickup') ||
                        order.dbStatus === 'Siap Diambil') && (
                        <button
                          type="button"
                          onClick={() => void handleAdvanceStatus(order)}
                          className="min-h-[46px] w-full flex items-center justify-center gap-2 bg-[#26160F] hover:bg-[#382015] text-[#FDB882] py-3 px-4 rounded-2xl font-bold text-xs shadow-xs transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          {order.dbStatus === 'Baru'
                            ? 'Mulai Sangrai & Packing (Diproses)'
                            : order.dbStatus === 'Diproses'
                              ? 'Siap Diambil di Counter Barista'
                              : 'Konfirmasi Pengambilan Selesai'}
                        </button>
                      )}

                    {order.readyForDelivery && !isComplete && (
                      <div className="bg-[#FDF3EB] border border-[#FDB882]/40 text-[#865225] p-3 rounded-2xl text-center text-xs font-bold">
                        Sudah Diserahkan ke Kurir DO ({order.raw.courierName || 'Mitra DO'})
                      </div>
                    )}

                    {isComplete && (
                      <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-2xl text-center text-xs font-bold flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        Pesanan Selesai Diterima Pelanggan
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: INVENTARIS STOK BIJI */}
      {adminTab === 'inventory' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h4 className="font-serif text-[18px] font-bold text-[#26160F]">
                Inventaris Biji Kopi &amp; Varian Kemasan
              </h4>
              <p className="text-xs text-[#75645C]">
                Atur stok fisik teraudit dan harga katalog Patawi BrewSpace
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setProductToEdit(null);
                setShowProductModal(true);
              }}
              className="min-h-[44px] flex items-center gap-1.5 bg-[#26160F] hover:bg-[#C86826] text-white px-4 py-2.5 rounded-2xl text-xs font-bold shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#FDB882]" /> Tambah Biji Kopi
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {products.map((p) => {
              const isLowStock = p.stock < 5;
              return (
                <div
                  key={p.id}
                  className="depth-card rim-light bg-white rounded-2xl border border-[#ECE4DA] p-4 shadow-warm-card space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-14 h-14 rounded-2xl overflow-hidden bg-[#FAF7F2] shrink-0 border border-[#ECE4DA]">
                        <img
                          src={p.image}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <h5 className="font-serif text-[14px] font-bold text-[#26160F] truncate">
                          {p.name}
                        </h5>
                        <span className="text-[10.5px] text-[#75645C] block">
                          {p.region} • {p.roastLevel} • {p.process}
                        </span>
                        <span className="font-serif text-xs font-bold text-[#C86826] block mt-0.5">
                          Rp {p.basePrice.toLocaleString('id-ID')} / {p.baseWeightLabel.toLowerCase()}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-md border block ${
                          isLowStock
                            ? 'bg-amber-50 text-amber-800 border-amber-300'
                            : 'bg-[#FDF3EB] text-[#865225] border-[#FDB882]/40'
                        }`}
                      >
                        Stok: {p.stock} kg
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#F4EFE9]">
                    <button
                      type="button"
                      onClick={() => void handleQuickRestock(p)}
                      className="min-h-[38px] flex-1 bg-[#FAF7F2] hover:bg-[#EFE8E0] text-[#865225] border border-[#ECE4DA] rounded-xl text-xs font-bold cursor-pointer"
                    >
                      +5 kg Restock
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProductToEdit(p);
                        setShowProductModal(true);
                      }}
                      className="min-h-[38px] flex-1 bg-[#26160F] hover:bg-[#C86826] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#FDB882]" /> Edit
                      Harga &amp; Detail
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: LAPORAN FINANSIAL SQL */}
      {adminTab === 'reports' && (
        <div className="space-y-4">
          <h4 className="font-serif text-[18px] font-bold text-[#26160F]">
            Laporan Finansial &amp; Performa Penjualan (Live Database)
          </h4>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="depth-card rim-light bg-white p-4 rounded-2xl border border-[#ECE4DA]">
              <span className="text-[11px] text-[#75645C] font-semibold block">
                Total Omzet Lunas
              </span>
              <span className="font-serif text-[20px] font-bold text-[#26160F] mt-1 block">
                Rp {(reports?.totalRevenue ?? 0).toLocaleString('id-ID')}
              </span>
            </div>
            <div className="depth-card rim-light bg-white p-4 rounded-2xl border border-[#ECE4DA]">
              <span className="text-[11px] text-[#75645C] font-semibold block">
                Pesanan Selesai
              </span>
              <span className="font-serif text-[20px] font-bold text-emerald-700 mt-1 block">
                {reports?.completedOrdersCount ?? 0} /{' '}
                {reports?.totalOrdersCount ?? 0}
              </span>
            </div>
            <div className="depth-card rim-light bg-white p-4 rounded-2xl border border-[#ECE4DA]">
              <span className="text-[11px] text-[#75645C] font-semibold block">
                Rata-rata Order (AOV)
              </span>
              <span className="font-serif text-[20px] font-bold text-[#C86826] mt-1 block">
                Rp {(reports?.aov ?? 0).toLocaleString('id-ID')}
              </span>
            </div>
            <div className="depth-card rim-light bg-white p-4 rounded-2xl border border-[#ECE4DA]">
              <span className="text-[11px] text-[#75645C] font-semibold block">
                Total Stok Biji
              </span>
              <span className="font-serif text-[20px] font-bold text-[#26160F] mt-1 block">
                {(reports?.totalStockKg ?? 0).toFixed(1)} kg
              </span>
            </div>
          </div>

          <div className="depth-card rim-light bg-white p-5 rounded-3xl border border-[#ECE4DA]">
            <h5 className="font-serif text-base font-bold text-[#26160F] mb-4">
              Tren Pendapatan 7 Hari Terakhir
            </h5>
            <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
              {(reports?.weeklyRevenue ?? []).map((day) => {
                const heightPct = Math.max(
                  8,
                  Math.round((day.revenue / maxDailyRevenue) * 100),
                );
                return (
                  <div
                    key={day.dateKey}
                    className="flex flex-col items-center gap-1.5 h-full justify-end"
                  >
                    <span className="text-[9.5px] font-mono text-[#75645C]">
                      {day.revenue > 0
                        ? `${Math.round(day.revenue / 1000)}k`
                        : '0'}
                    </span>
                    <div
                      className="w-full max-w-[36px] bg-gradient-to-t from-[#26160F] to-[#C86826] rounded-t-xl transition-all"
                      style={{ height: `${heightPct}%` }}
                      title={`${day.dayLabel}: Rp ${day.revenue.toLocaleString('id-ID')}`}
                    />
                    <span className="text-[11px] font-bold text-[#26160F]">
                      {day.dayLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PROFIL ROASTER & STATUS TOKO */}
      {adminTab === 'profile' && (
        <div className="depth-card rim-light bg-white rounded-3xl border border-[#ECE4DA] p-5 space-y-4">
          <div className="flex items-center gap-3.5">
            <img
              src={actor.avatarUrl || '/assets/9e21e.png'}
              alt={actor.fullName || actor.email}
              className="w-16 h-16 rounded-full object-cover border-2 border-[#C86826]"
            />
            <div>
              <h4 className="font-serif text-lg font-bold text-[#26160F]">
                {actor.fullName || 'Owner Patawi Roastery'}
              </h4>
              <p className="text-xs font-mono text-[#75645C]">{actor.email}</p>
              <span className="inline-flex items-center gap-1 mt-1 text-[10.5px] font-bold bg-[#FDF3EB] text-[#865225] px-2.5 py-0.5 rounded-full">
                <Award className="w-3 h-3 text-[#C86826]" />
                {actor.role.toUpperCase()} • Roastery Station Purwokerto Utara
              </span>
            </div>
          </div>

          {storeStatus && (
            <div className="bg-[#FAF7F2] p-4 rounded-2xl border border-[#ECE4DA] flex items-center justify-between gap-3">
              <div>
                <strong className="text-xs text-[#26160F] block">
                  Status Penerimaan Pesanan Toko
                </strong>
                <span className="text-[11px] text-[#75645C]">
                  Saat ini:{' '}
                  {storeStatus.is_open ? 'BUKA (Menerima Order)' : 'TUTUP'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleStoreOpen()}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  storeStatus.is_open
                    ? 'bg-emerald-600 text-white'
                    : 'bg-red-600 text-white'
                }`}
              >
                {storeStatus.is_open ? 'Tutup Sementara' : 'Buka Toko'}
              </button>
            </div>
          )}
        </div>
      )}

      {showProductModal && (
        <ProductManagementModal
          productToEdit={productToEdit}
          onSaved={() => void loadAll()}
          onShowToast={showToast}
          onClose={() => setShowProductModal(false)}
        />
      )}

      {showVoucherModal && (
        <VoucherManagementModal
          onUpdated={() => void loadAll()}
          onShowToast={showToast}
          onClose={() => setShowVoucherModal(false)}
        />
      )}
    </div>
  );
};
