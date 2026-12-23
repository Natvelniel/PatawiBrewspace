'use client';

import React from 'react';
import {
  ArrowSquareOut,
  MapPin,
  WhatsappLogo,
} from '@phosphor-icons/react';
import {
  STORE_ADDRESS,
  STORE_WHATSAPP_DISPLAY,
  STORE_WHATSAPP_URL,
} from '@/lib/config/brand';
import { useBrewSpace } from '@/context/BrewSpaceProvider';

export const BrewSpaceFooter: React.FC = () => {
  const { activeTab, setActiveTab } = useBrewSpace();

  return (
    <footer
      className={`bg-[var(--ptw-espresso-950)] text-[#EDE4D8] border-t border-[var(--ptw-crema-300)]/15 pb-[calc(6.75rem+env(safe-area-inset-bottom,12px))] md:pb-10 ${
        activeTab === 'home' ? '' : 'mt-12'
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-7 space-y-4">
          <div>
            <p className="font-serif text-2xl font-bold text-white leading-tight tracking-tight">
              Patawi Coffee Roastery
            </p>
            <p className="text-sm text-[#DDD0C0] mt-2 max-w-xl leading-relaxed">
              Sangrai segar mingguan untuk seduh rumahan maupun kebutuhan kafe
              di Purwokerto dan seluruh Indonesia.{' '}
              <span className="font-semibold text-[var(--ptw-gold-200)]">
                Free sampling bisa datang ke toko kami.
              </span>
            </p>
          </div>
          <div className="space-y-2 text-xs text-[#DDD0C0]">
            <p className="flex items-start gap-2.5">
              <MapPin
                size={16}
                weight="duotone"
                className="shrink-0 mt-0.5 text-[var(--ptw-crema-300)]"
                aria-hidden="true"
              />
              <span>{STORE_ADDRESS}</span>
            </p>
            <p className="flex items-center gap-2.5">
              <WhatsappLogo
                size={16}
                weight="duotone"
                className="shrink-0 text-[var(--ptw-crema-300)]"
                aria-hidden="true"
              />
              <a
                href={STORE_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--ptw-gold-200)] underline underline-offset-4 hover:text-white tabular-nums inline-flex items-center gap-1 transition-colors"
              >
                {STORE_WHATSAPP_DISPLAY}
                <ArrowSquareOut size={13} aria-hidden="true" />
              </a>
            </p>
          </div>
        </div>

        <nav
          aria-label="Navigasi Footer"
          className="md:col-span-5 grid grid-cols-2 gap-6 text-sm"
        >
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ptw-crema-300)] mb-2.5">
              Belanja
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="block text-left py-1.5 min-h-[44px] md:min-h-[36px] text-[#EDE4D8] hover:text-[var(--ptw-gold-200)] transition-colors"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className="block text-left py-1.5 min-h-[44px] md:min-h-[36px] text-[#EDE4D8] hover:text-[var(--ptw-gold-200)] transition-colors"
            >
              Katalog Biji Kopi
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('cart')}
              className="block text-left py-1.5 min-h-[44px] md:min-h-[36px] text-[#EDE4D8] hover:text-[var(--ptw-gold-200)] transition-colors"
            >
              Keranjang
            </button>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ptw-crema-300)] mb-2.5">
              Layanan
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('tracking')}
              className="block text-left py-1.5 min-h-[44px] md:min-h-[36px] text-[#EDE4D8] hover:text-[var(--ptw-gold-200)] transition-colors"
            >
              Lacak Pesanan
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="block text-left py-1.5 min-h-[44px] md:min-h-[36px] text-[#EDE4D8] hover:text-[var(--ptw-gold-200)] transition-colors"
            >
              Profil &amp; Favorit
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="block text-left py-1.5 min-h-[44px] md:min-h-[36px] text-[#EDE4D8] hover:text-[var(--ptw-gold-200)] transition-colors"
            >
              Member B2B &amp; Alamat
            </button>
          </div>
        </nav>
      </div>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#CBBBA8]">
        <p>© {new Date().getFullYear()} Patawi Coffee Roastery. Purwokerto Utara.</p>
        <p>Harga Member B2B tersedia untuk mitra kedai terdaftar.</p>
      </div>
    </footer>
  );
};
