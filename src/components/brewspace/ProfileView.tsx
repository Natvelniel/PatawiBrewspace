'use client';

import React from 'react';
import Link from 'next/link';
import {
  Heart,
  MapPin,
  Coffee,
  CreditCard,
  SignOut,
  CaretRight,
  User as UserIcon,
  SignIn,
  Flame,
  ArrowRight,
} from '@phosphor-icons/react';
import { useBrewSpace } from '@/context/BrewSpaceProvider';

export const ProfileView: React.FC = () => {
  const {
    favorites,
    toggleFavorite,
    setSelectedProductModal,
    setActiveTab,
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

  return (
    <div className="px-4 sm:px-6 pt-5 pb-8 space-y-5 font-sans">
      <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)]">
        Profil &amp; Favorit
      </h1>

      {isLoggedIn && currentUser ? (
        <section className="ptw-surface-card rounded-[24px] p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[var(--color-accent)] shrink-0 bg-[var(--color-bg-soft)]">
              <img
                src={currentUser.avatarUrl || '/assets/9e21e.png'}
                alt={currentUser.fullName || currentUser.email}
                width={64}
                height={64}
                onError={(e) => {
                  e.currentTarget.src = '/assets/9e21e.png';
                }}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="font-serif text-xl font-bold text-[var(--color-text-primary)] truncate">
                {currentUser.fullName || currentUser.email.split('@')[0]}
              </h2>
              <p className="text-xs text-[var(--color-text-muted)] truncate mt-0.5">
                {currentUser.role === 'customer'
                  ? maskEmail(currentUser.email)
                  : currentUser.email}
              </p>
              <span className="inline-flex items-center mt-1.5 text-xs font-semibold bg-[#FDF3EB] text-[var(--color-text-accent)] px-2.5 py-0.5 rounded-full border border-[#E6B88A]">
                {currentUser.memberStatus === 'active'
                  ? `Member ${currentUser.memberTier}`
                  : `Akun ${currentUser.role.toUpperCase()}`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-4 border-t border-[var(--color-border)] text-left sm:text-center">
            <div className="bg-[var(--color-bg-soft)] p-3 rounded-[12px] border border-[var(--color-border)] flex sm:block items-center justify-between">
              <span className="text-xs text-[var(--color-text-muted)] font-semibold block">
                Poin Sangrai
              </span>
              <span className="text-lg font-bold text-[var(--color-text-primary)] tabular-nums">
                {(currentUser.loyaltyPoints ?? 0).toLocaleString('id-ID')}
              </span>
            </div>
            <div className="bg-[var(--color-bg-soft)] p-3 rounded-[12px] border border-[var(--color-border)] flex sm:block items-center justify-between">
              <span className="text-xs text-[var(--color-text-muted)] font-semibold block">
                Status Member
              </span>
              <span className="text-sm font-bold text-[var(--color-text-accent)] uppercase">
                {currentUser.memberStatus}
              </span>
            </div>
            <div className="bg-[var(--color-bg-soft)] p-3 rounded-[12px] border border-[var(--color-border)] flex sm:block items-center justify-between">
              <span className="text-xs text-[var(--color-text-muted)] font-semibold block">
                Total Pesanan
              </span>
              <span className="text-lg font-bold text-[var(--color-text-primary)] tabular-nums">
                {orders.length}
              </span>
            </div>
          </div>

          {isAdmin && (
            <div className="pt-3 border-t border-[var(--color-border)] flex flex-col sm:flex-row gap-2">
              <Link
                href="/admin"
                className="min-h-[44px] flex-1 ptw-btn-espresso rounded-full px-4 text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Flame className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
                <span>Buka Konsol Admin</span>
              </Link>
            </div>
          )}
        </section>
      ) : (
        <section className="ptw-surface-card rounded-[24px] p-6 sm:p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-[var(--color-bg-oat)] text-[var(--color-text-accent)] flex items-center justify-center mx-auto">
            <UserIcon className="w-8 h-8" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="font-serif text-xl font-bold text-[var(--color-text-primary)]">
              Masuk ke Akun Patawi
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              Akses harga Member B2B, simpan biji kopi favorit, dan lacak
              riwayat pesanan Anda dari perangkat mana saja.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="min-h-[48px] px-8 ptw-btn-espresso rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <SignIn className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
            <span>Masuk / Daftar Akun</span>
          </button>
        </section>
      )}

      {/* Favorite Beans */}
      <section className="space-y-3">
        <h2 className="font-serif text-xl font-bold text-[var(--color-text-primary)]">
          Biji Kopi Favorit ({favProducts.length})
        </h2>

        {favProducts.length === 0 ? (
          <div className="ptw-surface-card rounded-[24px] p-6 text-center space-y-3">
            <p className="text-sm text-[var(--color-text-secondary)]">
              Belum ada biji kopi yang disimpan. Tekan ikon hati pada produk di
              katalog untuk menyimpannya di sini.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className="min-h-[44px] px-5 rounded-full ptw-btn-surface text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <span>Jelajahi Katalog</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {favProducts.map((p) => (
              <article
                key={p.id}
                className="ptw-surface-card rounded-[16px] p-3 flex items-center gap-3"
              >
                <button
                  type="button"
                  onClick={() => setSelectedProductModal(p)}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left group"
                >
                  <div className="w-14 h-14 aspect-square rounded-[10px] overflow-hidden bg-[var(--color-bg-soft)] shrink-0 ptw-img-frame">
                    <img
                      src={p.image}
                      alt={`Kemasan ${p.name}`}
                      width={56}
                      height={56}
                      onError={(e) => {
                        e.currentTarget.src = '/img/placeholder-bean.svg';
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-serif text-base font-bold text-[var(--color-text-primary)] truncate group-hover:text-[var(--color-text-accent)] transition-colors">
                      {p.name}
                    </h3>
                    <p className="text-xs font-semibold text-[var(--color-text-accent)] tabular-nums mt-0.5">
                      Rp {p.basePrice.toLocaleString('id-ID')} /{' '}
                      {p.baseWeightLabel.toLowerCase()}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleFavorite(p.id)}
                  aria-label={`Hapus ${p.name} dari favorit`}
                  className="min-w-[44px] min-h-[44px] rounded-full hover:bg-[var(--color-danger-bg)] text-[var(--color-danger)] flex items-center justify-center shrink-0 transition-colors"
                >
                  <Heart
                    className="w-4 h-4 text-[var(--color-danger)]"
                    weight="fill"
                    aria-hidden="true"
                  />
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Honest Roastery Info List (no toast-only stubs) */}
      <section className="ptw-surface-card rounded-[24px] divide-y divide-[var(--color-border)] overflow-hidden">
        <div className="p-4 flex items-start gap-3">
          <MapPin
            className="w-5 h-5 text-[var(--color-text-accent)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0 space-y-0.5">
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Lokasi Roastery
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab. Banyumas,
              Jawa Tengah 53171 · Free sampling bisa datang ke toko kami.
            </p>
            <a
              href="https://wa.me/6281327559999"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs font-semibold text-[var(--color-text-accent)] underline underline-offset-4 mt-1 tabular-nums"
            >
              WhatsApp: +62 813 2755 9999
            </a>
          </div>
        </div>

        <Link
          href="/account"
          className="min-h-[56px] p-4 flex items-center justify-between gap-3 hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          <div className="flex items-center gap-3">
            <Coffee
              className="w-5 h-5 text-[var(--color-text-accent)] shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                Pengajuan Member B2B &amp; Riwayat Lengkap
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">
                Ajukan harga khusus kafe/reseller dan cek arsip pesanan.
              </p>
            </div>
          </div>
          <CaretRight
            className="w-4 h-4 text-[var(--color-text-muted)] shrink-0"
            aria-hidden="true"
          />
        </Link>

        <div className="p-4 flex items-start gap-3">
          <CreditCard
            className="w-5 h-5 text-[var(--color-text-accent)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0 space-y-0.5">
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Metode Pembayaran
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Pembayaran online diproses otomatis melalui QRIS Dinamis &amp;
              Midtrans (mengikuti konfigurasi aktif toko).
            </p>
          </div>
        </div>
      </section>

      {isLoggedIn && (
        <button
          type="button"
          onClick={() => void logout()}
          className="min-h-[48px] w-full ptw-btn-surface text-[var(--color-danger)] rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[var(--color-danger-bg)] hover:border-[var(--color-danger)]/30"
        >
          <SignOut className="w-4 h-4" aria-hidden="true" />
          <span>Keluar dari Akun</span>
        </button>
      )}
    </div>
  );
};
