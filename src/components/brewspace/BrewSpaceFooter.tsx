'use client';

import React from 'react';
import Link from 'next/link';
import { MapPin, Phone, ExternalLink } from 'lucide-react';
import { useBrewSpace } from '@/context/BrewSpaceProvider';

export const BrewSpaceFooter: React.FC = () => {
  const { setActiveTab } = useBrewSpace();

  return (
    <footer className="border-t border-[var(--color-border-strong)] bg-[var(--color-bg-soft)] mt-10 pb-[calc(6.75rem+env(safe-area-inset-bottom,12px))] md:pb-10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-7 space-y-3">
          <div>
            <p className="font-serif text-xl font-bold text-[var(--color-text-primary)] leading-tight">
              Patawi Coffee Roastery
            </p>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-xl">
              Sangrai segar mingguan untuk seduh rumahan maupun kebutuhan kafe
              di Purwokerto dan seluruh Indonesia.{' '}
              <span className="font-medium text-[var(--color-text-primary)]">
                Free sampling bisa datang ke toko kami.
              </span>
            </p>
          </div>
          <div className="space-y-1.5 text-xs text-[var(--color-text-secondary)]">
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[var(--color-text-accent)]" aria-hidden="true" />
              <span>
                Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab.
                Banyumas, Jawa Tengah 53171
              </span>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="w-4 h-4 shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
              <a
                href="https://wa.me/6281327559999"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--color-text-accent)] underline underline-offset-4 hover:text-[var(--color-accent-hover)] tabular-nums inline-flex items-center gap-1"
              >
                +62 813 2755 9999
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </p>
          </div>
        </div>

        <nav
          aria-label="Navigasi Footer"
          className="md:col-span-5 grid grid-cols-2 gap-4 text-sm"
        >
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)] mb-2">
              Belanja
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="block text-left py-1.5 min-h-[44px] md:min-h-[36px] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className="block text-left py-1.5 min-h-[44px] md:min-h-[36px] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            >
              Katalog Biji Kopi
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('cart')}
              className="block text-left py-1.5 min-h-[44px] md:min-h-[36px] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            >
              Keranjang
            </button>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)] mb-2">
              Layanan
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('tracking')}
              className="block text-left py-1.5 min-h-[44px] md:min-h-[36px] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            >
              Lacak Pesanan
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="block text-left py-1.5 min-h-[44px] md:min-h-[36px] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            >
              Profil &amp; Favorit
            </button>
            <Link
              href="/menu"
              className="block py-1.5 min-h-[44px] md:min-h-[36px] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            >
              QR Menu Kedai
            </Link>
          </div>
        </nav>
      </div>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 border-t border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
        <p>© {new Date().getFullYear()} Patawi Coffee Roastery. Purwokerto Utara.</p>
        <p>Harga Member B2B tersedia untuk mitra kedai terdaftar.</p>
      </div>
    </footer>
  );
};
