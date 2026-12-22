import type { Metadata } from 'next';
import {
  Playfair_Display,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import { CartProvider } from '@/components/cart/CartProvider';
import { BrewSpaceProvider } from '@/context/BrewSpaceProvider';
import './globals.css';

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-playfair',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const appBaseUrl = process.env.APP_BASE_URL || 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: (() => {
    try {
      return new URL(appBaseUrl);
    } catch {
      return new URL('http://localhost:3000');
    }
  })(),
  title: 'Patawi BrewSpace | Specialty Coffee Roastery Purwokerto',
  description:
    'Biji kopi sangrai segar spesialti dari Purwokerto Utara untuk seduh rumahan dan mitra kedai B2B.',
  openGraph: {
    title: 'Patawi BrewSpace | Specialty Coffee Roastery',
    description:
      'Espresso blend premium, komersial, dan robusta pilihan. Sangrai segar mingguan dari Purwokerto Utara.',
    type: 'website',
    locale: 'id_ID',
    siteName: 'Patawi BrewSpace',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Patawi BrewSpace | Specialty Coffee Roastery',
    description:
      'Biji kopi sangrai segar dari Purwokerto Utara untuk seduh rumahan dan kedai.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${playfair.variable} ${jakarta.variable}`}
    >
      <body className="min-h-screen bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] antialiased">
        <CartProvider>
          <BrewSpaceProvider>{children}</BrewSpaceProvider>
        </CartProvider>
      </body>
    </html>
  );
}
