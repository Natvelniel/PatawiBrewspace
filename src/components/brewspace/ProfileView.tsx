'use client';

import React from 'react';
import Link from 'next/link';
import {
  Heart,
  MapPin,
  Coffee,
  CreditCard,
  LogOut,
  ChevronRight,
  Sparkles,
  User as UserIcon,
  LogIn,
  Flame,
  Bike,
} from 'lucide-react';
import { useBrewSpace } from '@/context/BrewSpaceProvider';

export const ProfileView: React.FC = () => {
  const {
    favorites,
    toggleFavorite,
    setSelectedProductModal,
    showToast,
    currentUser,
    isLoggedIn,
    setShowAuthModal,
    logout,
    products,
    orders,
  } = useBrewSpace();

  const favProducts = products.filter((p) => favorites.includes(p.id));

  const maskEmail = (email: string) => {
    const parts = email.split('@');
    if (parts.length !== 2) return email;
    const [name, domain] = parts;
    if (name.length <= 4) return `${name[0]}••••@${domain}`;
    return `${name.slice(0, 3)}••••••${name.slice(-2)}@${domain}`;
  };

  const isAdmin =
    currentUser?.role === 'admin' || currentUser?.role === 'owner';
  const isDelivery = currentUser?.role === 'delivery' || isAdmin;

  return (
    <div className="pb-24 pt-4 px-4 sm:px-6 bg-[#FAF7F2] min-h-full space-y-4 font-sans">
      {isLoggedIn && currentUser ? (
        <div className="bg-white rounded-[24px] border border-[#ECE4DA] p-3 depth-card rim-light shadow-[0_4px_16px_rgba(22,12,7,0.06)]">
          <div className="flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#C86826] shadow-xs shrink-0 bg-[#FAF7F2]">
              <img
                src={currentUser.avatarUrl || '/assets/9e21e.png'}
                alt={currentUser.fullName || currentUser.email}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-serif text-[18px] font-bold text-[#26160F] truncate">
                  {currentUser.fullName || currentUser.email.split('@')[0]}
                </h3>
                <Sparkles className="w-4 h-4 text-[#C86826] shrink-0" />
              </div>
              <p className="text-xs text-[#75645C] font-mono tracking-tight truncate mt-0.5">
                {currentUser.role === 'customer'
                  ? maskEmail(currentUser.email)
                  : currentUser.email}
              </p>
              <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-bold bg-[#FDF3EB] text-[#865225] px-2.5 py-0.5 rounded-full border border-[#FDB882]/40">
                {currentUser.memberStatus === 'active'
                  ? `Member ${currentUser.memberTier}`
                  : `Akun ${currentUser.role.toUpperCase()}`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-[#F4EFE9] text-center">
            <div className="bg-[#FAF7F2] p-2.5 rounded-[12px] border border-[#ECE4DA] depth-card">
              <span className="text-[10px] text-[#75645C] font-bold uppercase tracking-wider block">
                Poin Sangrai
              </span>
              <span className="font-serif text-[16px] font-bold text-[#26160F]">
                {(currentUser.loyaltyPoints ?? 0).toLocaleString('id-ID')}
              </span>
            </div>
            <div className="bg-[#FAF7F2] p-2.5 rounded-[12px] border border-[#ECE4DA] depth-card">
              <span className="text-[10px] text-[#75645C] font-bold uppercase tracking-wider block">
                Status Member
              </span>
              <span className="font-serif text-[14px] font-bold text-[#C86826] uppercase">
                {currentUser.memberStatus}
              </span>
            </div>
            <div className="bg-[#FAF7F2] p-2.5 rounded-[12px] border border-[#ECE4DA] depth-card">
              <span className="text-[10px] text-[#75645C] font-bold uppercase tracking-wider block">
                Total Pesanan
              </span>
              <span className="font-serif text-[16px] font-bold text-[#26160F]">
                {orders.length}
              </span>
            </div>
          </div>

          {(isAdmin || isDelivery) && (
            <div className="mt-4 pt-3 border-t border-[#F4EFE9] flex flex-wrap gap-2">
              {isAdmin && (
                <Link
                  href="/admin"
                  className="min-h-[44px] flex-1 bg-[#26160F] hover:bg-[#3E2419] text-[#FDB882] rounded-full px-4 py-2 text-xs font-bold flex items-center justify-center gap-2"
                >
                  <Flame className="w-4 h-4" /> Buka Konsol Admin Roastery
                </Link>
              )}
              {isDelivery && (
                <Link
                  href="/delivery"
                  className="min-h-[44px] flex-1 bg-[#865225] hover:bg-[#6E421D] text-white rounded-full px-4 py-2 text-xs font-bold flex items-center justify-center gap-2"
                >
                  <Bike className="w-4 h-4 text-[#FDB882]" /> Buka Dashboard Kurir DO
                </Link>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-[24px] border border-[#ECE4DA] p-3 sm:p-5 depth-card rim-light shadow-[0_4px_16px_rgba(22,12,7,0.06)] text-center space-y-3.5">
          <div className="w-16 h-16 rounded-full bg-[#EFE8E0] text-[#865225] flex items-center justify-center mx-auto shadow-inner">
            <UserIcon className="w-8 h-8" />
          </div>
          <div>
            <h3 className="font-serif text-[18px] font-bold text-[#26160F]">
              Masuk ke Akun Patawi
            </h3>
            <p className="text-xs text-[#75645C] mt-1 leading-relaxed">
              Nikmati harga member, poin reward, dan pelacakan pesanan lintas
              perangkat secara real-time.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="min-h-[48px] w-full bg-[#26160F] hover:bg-[#3E2419] active:scale-[0.98] text-[#FDB882] py-3.5 px-4 rounded-full text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" /> Masuk / Daftar Akun
          </button>
        </div>
      )}

      {/* Favorite Beans */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="font-serif text-[17px] font-bold text-[#26160F]">
            Biji Kopi Favorit ({favProducts.length})
          </h4>
        </div>

        {favProducts.length === 0 ? (
          <p className="text-xs text-[#75645C] italic">
            Belum ada biji kopi yang ditandai sebagai favorit.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {favProducts.map((p) => (
              <div
                key={p.id}
                onClick={() => setSelectedProductModal(p)}
                className="bg-white rounded-[24px] border border-[#ECE4DA] p-3 flex items-center justify-between cursor-pointer hover:bg-[#FAF7F2] transition-colors depth-card rim-light"
              >
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 aspect-square rounded-[12px] overflow-hidden bg-[#FAF7F2] shrink-0 border border-[#ECE4DA]">
                    <img
                      src={p.image}
                      alt={p.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <h5 className="font-serif text-[14px] font-bold text-[#26160F] line-clamp-1">
                      {p.name}
                    </h5>
                    <span className="text-xs text-[#865225] font-semibold">
                      Rp {p.basePrice.toLocaleString('id-ID')} / {p.baseWeightLabel.toLowerCase()}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void toggleFavorite(p.id);
                  }}
                  className="min-w-[40px] min-h-[40px] p-2 text-red-500 hover:bg-red-50 rounded-full flex items-center justify-center cursor-pointer transition-colors active:scale-90"
                  aria-label="Hapus Favorit"
                >
                  <Heart className="w-4 h-4 fill-red-500" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Settings / Info Menu */}
      <div className="bg-white rounded-[24px] border border-[#ECE4DA] divide-y divide-[#F4EFE9] shadow-[0_4px_16px_rgba(22,12,7,0.06)] overflow-hidden depth-card rim-light">
        <button
          type="button"
          onClick={() =>
            showToast(
              'Patawi Coffee Roastery: Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab. Banyumas 53171 (WA +62 813 2755 9999)',
            )
          }
          className="min-h-[52px] w-full p-4 flex items-center justify-between hover:bg-[#FAF7F2] text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <MapPin className="w-4 h-4 text-[#865225]" />
            <span className="text-xs font-semibold text-[#26160F]">
              Lokasi Roastery (Purwokerto Utara, Banyumas)
            </span>
          </div>
          <ChevronRight className="w-4 h-4 text-[#75645C]" />
        </button>

        <Link
          href="/account"
          className="min-h-[52px] w-full p-4 flex items-center justify-between hover:bg-[#FAF7F2] text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <Coffee className="w-4 h-4 text-[#865225]" />
            <span className="text-xs font-semibold text-[#26160F]">
              Pengajuan Member B2B / Wholesale &amp; Riwayat Lengkap
            </span>
          </div>
          <ChevronRight className="w-4 h-4 text-[#75645C]" />
        </Link>

        <button
          type="button"
          onClick={() =>
            showToast('Metode pembayaran aktif: QRIS Dinamis & Midtrans')
          }
          className="min-h-[52px] w-full p-4 flex items-center justify-between hover:bg-[#FAF7F2] text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <CreditCard className="w-4 h-4 text-[#865225]" />
            <span className="text-xs font-semibold text-[#26160F]">
              Metode Pembayaran QRIS &amp; E-Wallet
            </span>
          </div>
          <ChevronRight className="w-4 h-4 text-[#75645C]" />
        </button>
      </div>

      {isLoggedIn && (
        <div className="pt-2">
          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[44px] w-full py-3 text-center text-xs font-bold text-red-600 hover:text-red-700 bg-white border border-[#ECE4DA] rounded-full flex items-center justify-center gap-1.5 cursor-pointer active:scale-98"
          >
            <LogOut className="w-3.5 h-3.5" /> Keluar dari Akun
          </button>
        </div>
      )}
    </div>
  );
};
