'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bike,
  Navigation,
  CheckCircle2,
  Phone,
  MessageSquare,
  Star,
  ShieldCheck,
  Wallet,
  User,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import type { DeliveryDashboardResponse, OrderDetail } from '@/lib/types/domain';

type DeliveryTab = 'active' | 'history' | 'earnings' | 'profile';

export const DeliveryDashboardView: React.FC = () => {
  const [deliveryTab, setDeliveryTab] = useState<DeliveryTab>('active');
  const [data, setData] = useState<DeliveryDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch('/api/delivery/orders', { cache: 'no-store' });
      if (res.ok) {
        setData((await res.json()) as DeliveryDashboardResponse);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadDashboard();
    }, 10000);
    return () => clearInterval(id);
  }, [loadDashboard]);

  const handleAction = async (
    order: OrderDetail,
    action: 'pickup' | 'deliver',
  ) => {
    const res = await fetch(
      `/api/delivery/orders/${encodeURIComponent(order.id)}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      },
    );
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      showToast(json.error || 'Gagal memperbarui status pengantaran.');
      return;
    }
    showToast(
      action === 'pickup'
        ? `Paket #${order.id} telah di-pickup dari Roastery.`
        : `Pesanan #${order.id} selesai diterima pelanggan! Komisi tercatat.`,
    );
    await loadDashboard();
  };

  const courier = data?.courier;
  const activeOrders = data?.activeOrders ?? [];
  const pendingRoasteryOrders = data?.pendingRoasteryOrders ?? [];
  const historyOrders = data?.historyOrders ?? [];

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#26160F] font-sans">
      {toastMsg && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 bg-[#26160F] text-[#FAF7F2] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xl border border-[#382015] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#FDB882]" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-24 space-y-5">
        {/* 1. Driver Profile & Live Dispatch Header */}
        <div className="depth-card-dark rim-light-dark text-white rounded-3xl p-5 sm:p-6 border border-[#382015] shadow-warm-card-dark">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#C86826]/30 border border-[#C86826]/50 flex items-center justify-center text-[#FDB882]">
                <Bike className="w-4 h-4" />
              </div>
              <span className="text-[11px] font-bold tracking-wider uppercase text-[#FDB882]">
                GOSEND MITRA KURIR DO
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-[10.5px] font-bold border border-emerald-500/30">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Siap Antar
              </span>
              <Link
                href="/"
                className="min-h-[38px] flex items-center text-xs font-semibold bg-white/10 hover:bg-white/20 text-[#D9CEC5] px-3.5 py-1.5 rounded-full transition-colors border border-white/10"
              >
                Beranda Toko &gt;
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-3.5 mt-4">
            <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-[#C86826] bg-[#FAF7F2] shrink-0 shadow-xs">
              <img
                src={courier?.avatarUrl || '/assets/9e21e.png'}
                alt={courier?.fullName || 'Kurir'}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-serif text-[18px] font-bold text-white leading-tight">
                  {courier?.fullName || 'Mitra Kurir Patawi'}
                </h3>
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              </div>
              <div className="flex items-center gap-2 text-xs text-[#D9CEC5] mt-1 flex-wrap">
                <span className="font-mono font-bold text-[#26160F] bg-white px-2 py-0.5 rounded text-[11px]">
                  {courier?.courierPlate || 'B 4521 SRX'}
                </span>
                <span className="text-[#FDB882] text-[11px] font-medium">
                  {courier?.courierVehicle || 'Honda Vario 160 Hitam'}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-4 pt-3.5 border-t border-white/10 text-center">
            <div className="bg-white/5 p-2.5 rounded-2xl border border-white/10">
              <span className="text-[10px] text-[#D9CEC5] block font-medium">
                Tugas Selesai
              </span>
              <span className="font-serif text-[15px] font-bold text-white mt-0.5 block">
                {data?.earnings.completedCount ?? 0} Paket
              </span>
            </div>
            <div className="bg-white/5 p-2.5 rounded-2xl border border-white/10">
              <span className="text-[10px] text-[#D9CEC5] block font-medium">
                Tugas Aktif
              </span>
              <span className="font-serif text-[15px] font-bold text-emerald-400 mt-0.5 block">
                {activeOrders.length} Paket
              </span>
            </div>
            <div className="bg-white/5 p-2.5 rounded-2xl border border-white/10">
              <span className="text-[10px] text-[#D9CEC5] block font-medium">
                Rating Mitra
              </span>
              <div className="flex items-center justify-center gap-1 text-[#FDB882] font-serif text-[15px] font-bold mt-0.5">
                <Star className="w-3.5 h-3.5 fill-[#FDB882]" />
                <span>4.9</span>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="bg-white p-1.5 rounded-2xl border border-[#ECE4DA] grid grid-cols-4 gap-1.5 shadow-2xs">
          {[
            { id: 'active' as DeliveryTab, label: 'Tugas Antar', icon: Bike },
            {
              id: 'history' as DeliveryTab,
              label: 'Riwayat',
              icon: CheckCircle2,
            },
            { id: 'earnings' as DeliveryTab, label: 'Performa', icon: Wallet },
            { id: 'profile' as DeliveryTab, label: 'Akun Kurir', icon: User },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = deliveryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDeliveryTab(tab.id)}
                className={`min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-[#865225] text-white shadow-xs'
                    : 'text-[#5C4D46] hover:bg-[#FAF7F2]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ACTIVE DELIVERIES */}
        {deliveryTab === 'active' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h4 className="font-serif text-[18px] font-bold text-[#26160F]">
                  Tugas Pengantaran Hari Ini
                </h4>
              </div>
              <button
                type="button"
                onClick={() => void loadDashboard()}
                className="text-xs font-bold text-[#865225] bg-[#FDF3EB] px-3 py-1 rounded-full border border-[#FDB882]/40 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> {activeOrders.length} Aktif
              </button>
            </div>

            {pendingRoasteryOrders.length > 0 && (
              <div className="depth-card rim-light bg-[#FAF7F2] p-4 rounded-2xl border border-[#ECE4DA] space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#865225]">
                  <span>
                    Menunggu Penyiapan Roastery ({pendingRoasteryOrders.length}{' '}
                    Pesanan)
                  </span>
                  <span className="text-[10px] bg-[#EFE8E0] text-[#75645C] px-2.5 py-0.5 rounded-full font-semibold">
                    Dalam Sangrai
                  </span>
                </div>
                <p className="text-[11px] text-[#75645C] leading-relaxed">
                  Pesanan sedang disangrai dan dipacking tim Roastery Purwokerto
                  Utara. Otomatis muncul di daftar tugas setelah Admin menekan
                  tombol <em>Serahkan ke Kurir DO</em>.
                </p>
              </div>
            )}

            {!loading && activeOrders.length === 0 && (
              <div className="depth-card rim-light bg-white rounded-3xl p-8 border border-[#ECE4DA] text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto opacity-80" />
                <h4 className="font-serif text-base font-bold text-[#26160F]">
                  Semua Tugas Antar Selesai!
                </h4>
                <p className="text-xs text-[#75645C] max-w-xs mx-auto">
                  Menunggu dispatch berikutnya dari Roastery Purwokerto Utara.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              {activeOrders.map((order) => {
                const isPickedUp = Boolean(order.pickedUpAt);
                return (
                  <div
                    key={order.id}
                    className="depth-card rim-light bg-white rounded-3xl border border-[#ECE4DA] p-5 shadow-warm-card space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-[#F4EFE9] pb-3.5">
                      <div>
                        <span className="font-serif text-[17px] font-bold text-[#26160F]">
                          #{order.id}
                        </span>
                        <span className="ml-2 text-[10px] font-bold bg-[#EFE8E0] text-[#865225] px-2.5 py-0.5 rounded-md">
                          {order.courierService}
                        </span>
                        <p className="text-[11px] text-[#75645C] mt-1">
                          {order.items.length} item kopi sangrai Patawi
                        </p>
                      </div>
                      <span className="text-[10.5px] font-bold px-3 py-1 rounded-full bg-[#FDF3EB] text-[#865225] border border-[#FDB882]/40">
                        {isPickedUp ? 'Dalam Pengantaran' : 'Siap Dijemput'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between bg-[#FAF7F2] p-3.5 rounded-2xl border border-[#ECE4DA] gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] text-[#75645C] font-semibold uppercase block">
                          Penerima Paket:
                        </span>
                        <strong className="text-xs text-[#26160F] block truncate">
                          {order.customerName}
                        </strong>
                        <span className="text-[11px] text-[#865225]">
                          {order.customerWa}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={`tel:${order.customerWa}`}
                          className="w-10 h-10 rounded-full bg-white text-[#865225] border border-[#ECE4DA] flex items-center justify-center"
                          title="Telepon Pelanggan"
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                        <a
                          href={`https://wa.me/${order.customerWa.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="w-10 h-10 rounded-full bg-[#26160F] text-[#FDB882] flex items-center justify-center"
                          title="Chat WhatsApp"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </a>
                      </div>
                    </div>

                    <div className="bg-[#FAF7F2] p-4 rounded-2xl border border-[#ECE4DA] space-y-3 text-xs">
                      <div>
                        <span className="text-[10px] font-bold text-emerald-800 uppercase block">
                          Pick-up Roastery
                        </span>
                        <strong className="text-[#26160F]">
                          Patawi Coffee Roastery
                        </strong>
                        <p className="text-[11px] text-[#75645C]">
                          Perum Puri Intan No 91 Pabuaran, Purwokerto Utara,
                          Kab. Banyumas, Jawa Tengah 53171
                        </p>
                      </div>
                      <div className="pt-2 border-t border-[#ECE4DA]">
                        <span className="text-[10px] font-bold text-[#865225] uppercase block">
                          Drop-off Penerima
                        </span>
                        <strong className="text-[#26160F]">
                          {order.shippingAddress}
                        </strong>
                      </div>
                    </div>

                    {!isPickedUp ? (
                      <button
                        type="button"
                        onClick={() => void handleAction(order, 'pickup')}
                        className="min-h-[46px] w-full flex items-center justify-center gap-2 bg-[#26160F] hover:bg-[#382015] text-[#FDB882] py-3.5 px-4 rounded-2xl font-bold text-xs cursor-pointer"
                      >
                        <Navigation className="w-4 h-4" />
                        Konfirmasi: Pesanan Diambil Kurir
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleAction(order, 'deliver')}
                        className="min-h-[46px] w-full flex items-center justify-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white py-3.5 px-4 rounded-2xl font-bold text-xs cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Konfirmasi: Pesanan Selesai Diterima
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* HISTORY TAB */}
        {deliveryTab === 'history' && (
          <div className="space-y-4">
            <h4 className="font-serif text-[18px] font-bold text-[#26160F]">
              Riwayat Pengantaran Selesai ({historyOrders.length})
            </h4>
            {historyOrders.map((ho) => (
              <div
                key={ho.id}
                className="depth-card rim-light bg-white rounded-3xl border border-[#ECE4DA] p-4.5 shadow-warm-card space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-serif text-sm font-bold text-[#26160F]">
                    #{ho.id}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Selesai Antar
                  </span>
                </div>
                <p className="text-xs text-[#5C4D46]">
                  Penerima: {ho.customerName} • {ho.shippingAddress}
                </p>
                <div className="flex justify-between text-xs pt-2 border-t border-[#F4EFE9]">
                  <span className="text-[#75645C]">Komisi Kurir:</span>
                  <strong className="font-serif text-[#26160F]">
                    Rp {(ho.courierCommission ?? 12000).toLocaleString('id-ID')}
                  </strong>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* EARNINGS TAB */}
        {deliveryTab === 'earnings' && (
          <div className="space-y-4">
            <h4 className="font-serif text-[18px] font-bold text-[#26160F]">
              Dompet Mitra &amp; Performa Kurir (Real Ledger)
            </h4>

            <div className="depth-card rim-light bg-white rounded-3xl border border-[#ECE4DA] p-5 shadow-warm-card space-y-4">
              <div>
                <span className="text-xs text-[#75645C] block font-medium">
                  Total Komisi Terkumpul
                </span>
                <span className="font-serif text-[26px] font-bold text-[#26160F]">
                  Rp {(data?.earnings.totalEarnings ?? 0).toLocaleString('id-ID')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#F4EFE9]">
                <div className="bg-[#FAF7F2] p-3.5 rounded-2xl border border-[#ECE4DA]">
                  <span className="text-[10px] text-[#75645C] block font-medium">
                    Komisi Hari Ini
                  </span>
                  <span className="font-serif text-sm font-bold text-[#865225] mt-0.5 block">
                    Rp {(data?.earnings.todayEarnings ?? 0).toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="bg-[#FAF7F2] p-3.5 rounded-2xl border border-[#ECE4DA]">
                  <span className="text-[10px] text-[#75645C] block font-medium">
                    Total Paket Sukses
                  </span>
                  <span className="font-serif text-sm font-bold text-emerald-700 mt-0.5 block">
                    {data?.earnings.completedCount ?? 0} Pengantaran
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PROFILE TAB */}
        {deliveryTab === 'profile' && (
          <div className="depth-card rim-light bg-white rounded-3xl border border-[#ECE4DA] p-5 space-y-3 text-xs">
            <h4 className="font-serif text-[18px] font-bold text-[#26160F]">
              Data Mitra Pengemudi
            </h4>
            <div className="flex justify-between py-2 border-b border-[#F4EFE9]">
              <span className="text-[#75645C]">Nama Lengkap:</span>
              <strong className="text-[#26160F]">
                {courier?.fullName || 'Rian Hidayat'}
              </strong>
            </div>
            <div className="flex justify-between py-2 border-b border-[#F4EFE9]">
              <span className="text-[#75645C]">Kendaraan Operasional:</span>
              <strong className="text-[#26160F]">
                {courier?.courierVehicle} ({courier?.courierPlate})
              </strong>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#75645C]">Status Akun:</span>
              <span className="text-emerald-800 font-bold bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                Terverifikasi Aktif
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
