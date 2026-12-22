# Patawi BrewSpace

Platform pemesanan biji kopi sangrai segar dan konsol operasional admin untuk **Patawi Coffee Roastery** (Purwokerto Utara, Banyumas).

## Fitur Utama
- **Storefront Pelanggan (`/`):** Katalog biji kopi dengan varian ukuran & profil gilingan, harga Member B2B otomatis, voucher promo, checkout Kurir In-House / Self Pick-up, pembayaran QRIS Dinamis (unduh PNG + verifikasi otomatis), pelacakan pesanan 6 tahap, dan invoice PDF.
- **QR Menu Kedai (`/menu`) & Akun Member (`/account`):** Pengajuan akses Member B2B dan riwayat pesanan.
- **Konsol Admin (`/admin`):** Ringkasan omzet WIB, manajemen pesanan & resi, katalog produk + upload gambar (Supabase Storage `product-images`), buku besar stok atomik, voucher promo, persetujuan member B2B, dan **`/admin/settings`** (status buka/tutup, batas waktu QRIS, alamat pickup, tarif ongkir In-House).

## Tech Stack
- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4
- **Database, Auth & Storage:** PostgreSQL / Supabase
- **Pembayaran:** Adapter Pattern (`simulator` untuk demo/staging, **`midtrans`** Core API QRIS untuk production)
- **Keamanan & Infrastruktur:** Upstash Redis Rate Limiter, Cloudflare Turnstile, Resend Email, Fonnte/Wablas WhatsApp, Security Headers & CSP

## Menjalankan Secara Lokal

1. Salin environment template:
   ```bash
   cp .env.example .env.local
   ```
2. Isi kredensial Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `DATABASE_URL`). Untuk demo lokal, biarkan `APP_ENV=staging` dan `PAYMENT_DRIVER=simulator`.
3. Install dependencies & jalankan server:
   ```bash
   npm install
   npm run dev
   ```
   *(Untuk pengembangan lokal, set `APP_BASE_URL=http://localhost:3000` di `.env.local` dan pastikan migrasi Supabase `001`–`009` sudah dijalankan.)*
4. Verifikasi sebelum deploy:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

## Panduan Go-Live & Serah Terima (Client)

Lihat panduan lengkap langkah demi langkah (migrasi database `001`–`009`, setup Midtrans QRIS, Resend, Turnstile, Upstash, cron 5 menit untuk Vercel Hobby via Supabase `pg_cron` / Upstash QStash, maupun deploy VPS Docker) di:

**[docs/HANDOVER.md](./docs/HANDOVER.md)**
