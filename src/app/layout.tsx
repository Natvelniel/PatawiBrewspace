import type { Metadata } from 'next';
import {
  Inter,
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

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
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
      className={`${playfair.variable} ${inter.variable} ${jakarta.variable}`}
    >
      <body className="min-h-screen bg-[#FAF7F2] text-[#26160F] antialiased">
        <CartProvider>
          <BrewSpaceProvider>{children}</BrewSpaceProvider>
        </CartProvider>
      </body>
    </html>
  );
}
