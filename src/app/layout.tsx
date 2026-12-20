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

export const metadata: Metadata = {
  title: 'Patawi BrewSpace | Specialty Coffee Roastery',
  description:
    'Biji kopi sangrai segar spesialti Indonesia untuk seduh rumahan dan mitra kedai.',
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
