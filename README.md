# ☕ Patawi BrewSpace

Platform pemesanan biji kopi sangrai segar dan konsol operasional admin untuk **Patawi Coffee Roastery** (Purwokerto Utara, Banyumas).

Dirancang dengan arsitektur **SPA pelanggan tunggal (`/`)**, **konsol admin lengkap (`/admin`)**, **keamanan produksi fail-closed**, dan siap dipasang oleh klien dengan **1 file database bootstrap**.

---

## ✨ Fitur Utama

### Storefront Pelanggan (`/`)
- **Katalog & Detail Produk** — Varian ukuran (`200g`, `500g`, `1kg`), profil gilingan, harga grosir Member B2B otomatis, dan catatan rasa.
- **Keranjang & Checkout Cerdas** — Pilihan **Kurir In-House Area Purwokerto** (dengan geofence otomatis) & **Self Pick-up di Outlet**, voucher promo, serta auto-fill alamat utama & nomor WA.
- **Pembayaran QRIS Dinamis** — Mode `simulator` untuk demo/staging dan adapter **`midtrans`** Core API QRIS untuk produksi (termasuk **Unduh PNG QRIS** & verifikasi otomatis via webhook SHA-512).
- **Pelacakan 6 Tahap & Invoice** — Status real-time, **PIN Pengambilan** untuk Self Pick-up, fitur **Lacak dengan Token** bagi pembeli tamu di perangkat lain, **Pesan Lagi (Reorder)** 1-klik, dan cetak/kirim ulang invoice.
- **Profil & Buku Alamat** — Edit profil, simpan hingga **5 alamat pengiriman**, atur preferensi gilingan & metode penerimaan default, serta pengajuan **Member B2B** langsung dari tab Profil.

> *Catatan: Seluruh rute toko lama (`/menu`, `/cart`, `/checkout`, `/account`, `/orders/lookup`) otomatis diarahkan ke tab yang sesuai di `/?tab=...`. Rute `/orders/[id]` tetap aktif untuk tautan email invoice, redirect Midtrans, dan detail pesanan admin.*

### Konsol Admin (`/admin`)
- **Ringkasan Operasional** — Omzet lunas hari ini & 7 hari terakhir (WIB), rata-rata pesanan (AOV), antrean pesanan, pengajuan member, dan peringatan stok menipis.
- **Manajemen Pesanan & Stok** — Transisi status atomik (`FOR UPDATE`), resi kurir, restock otomatis saat batal/kedaluwarsa/refund, dan buku besar pergerakan stok.
- **Katalog, Upload Foto & Promo** — CRUD produk/varian, upload foto langsung ke Supabase Storage (`product-images`) dengan validasi magic-byte, voucher promo, dan persetujuan **Member B2B**.
- **Pengaturan Toko (`/admin/settings`)** — Buka/tutup toko, pesan tutup, batas waktu QRIS, toggle COD Pick-up (API), alamat pickup, serta tarif & area Kurir In-House.

---

## 🛠 Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| **Framework & UI** | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4 |
| **Database, Auth & Storage** | PostgreSQL / Supabase (Supavisor Pooler port `6543`, RLS ketat) |
| **Pembayaran** | Adapter Pattern — `simulator` (demo) / **`midtrans`** Core API QRIS (live) |
| **Notifikasi** | WhatsApp (**Fonnte** / **Wablas**) & Email Invoice (**Resend**) |
| **Keamanan & Anti-Bot** | Upstash Redis Rate Limiter, Cloudflare Turnstile, CSP & Security Headers |
| **Deployment** | Vercel (`sin1`) atau VPS Ubuntu (Docker + Caddy SSL otomatis) |

---

## 🚀 Quick Start (Lokal)

### 1. Setup Database Supabase (1 File)
1. Buat project Supabase baru (rekomendasi region **`ap-southeast-1` Singapore**).
2. Buka **SQL Editor**, lalu jalankan **1 file**:
   ```text
   supabase/bootstrap_all.sql
   ```
   *(File ini sudah mencakup seluruh migrasi `001`–`010`: schema, seed katalog 2026, RLS & grants ketat, bucket `product-images`, cleanup data demo, tabel `user_addresses` & preferensi seduh, serta grant `order_status_logs`.)*
3. Di **Authentication → Providers → Email**, aktifkan **Confirm email** (`ON`).

### 2. Konfigurasi Environment
```bash
cp .env.example .env.local
```
Untuk pengembangan lokal, pastikan set:
```env
APP_ENV=development
APP_BASE_URL=http://localhost:3000
PAYMENT_DRIVER=simulator
```
Lengkapi `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, dan `DATABASE_URL` (Transaction Pooler port `6543`).

### 3. Install & Jalankan
```bash
npm install
npm run dev
```
Buka `http://localhost:3000`.

### 4. Verifikasi Sebelum Deploy
```bash
npm run typecheck
npm test
npm run build
```

---

## 📦 Panduan Serah Terima & Go-Live (Client)

Semua langkah produksi ("Tinggal Pasang") — mulai dari promosi akun **Owner**, aktivasi **Midtrans Live QRIS**, setup **Resend / Fonnte / Wablas / Upstash / Turnstile**, **cron 5 menit** (Vercel Hobby via `pg_cron` Supabase / Upstash QStash), hingga **deploy mandiri di VPS Ubuntu (Docker + Caddy)** — tersedia lengkap di:

- **[HANDOFF.md](./HANDOFF.md)** — Ringkasan eksekutif & peta jalan cepat untuk klien.
- **[docs/HANDOVER.md](./docs/HANDOVER.md)** — Panduan teknis lengkap langkah demi langkah & checklist Go-Live.
- **[docs/UAT_CHECKLIST.md](./docs/UAT_CHECKLIST.md)** — Checklist pengujian UAT sebelum Go-Live.

---

## 📁 Struktur Penting

```text
supabase/
├── bootstrap_all.sql        # 1-file bootstrap untuk project Supabase BARU (001–010)
└── migrations/              # File migrasi individual 001–010 (untuk DB yang sudah jalan)
src/
├── app/                     # Next.js App Router (SPA /, /admin, /orders/[id], /api/*, SEO)
├── components/brewspace/    # UI Storefront SPA pelanggan
├── components/admin/        # UI Konsol Admin
├── context/                 # State global storefront (BrewSpaceProvider)
└── lib/                     # Adapter pembayaran/WA/rate-limit, services, validators, auth
docs/
└── HANDOVER.md              # Dokumentasi Go-Live & operasional klien
```
