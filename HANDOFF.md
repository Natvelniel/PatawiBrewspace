# 🤝 Patawi BrewSpace — Ringkasan Serah Terima (Client Handoff)

Dokumen ini adalah **pintu masuk cepat** bagi tim klien / pemilik **Patawi Coffee Roastery** saat menerima repositori ini. Untuk detail teknis perintah SQL, environment variable, dan deploy server, lihat **[docs/HANDOVER.md](./docs/HANDOVER.md)**.

---

## ✅ Apa yang Sudah Siap Pakai

| Area | Status | Keterangan |
| :--- | :---: | :--- |
| **Database & Storage** | Siap | **1 file** `supabase/bootstrap_all.sql` (gabungan migrasi `001`–`010`, khusus project Supabase baru 1× jalan, RLS & grants ketat). |
| **Storefront Pelanggan (`/`)** | Siap | SPA tunggal: katalog, keranjang, voucher, checkout Purwokerto/pickup, QRIS dinamis, pelacakan 6 tahap + lookup token, profil & buku alamat. |
| **Konsol Admin (`/admin`)** | Siap | Dashboard omzet WIB, kelola pesanan/resi, katalog + upload gambar, stok atomik, voucher, member B2B, dan `/admin/settings`. |
| **Pembayaran (`Midtrans`)** | Siap Pasang | Mode demo `simulator` aktif di staging; tinggal ganti `PAYMENT_DRIVER=midtrans` + key produksi + URL webhook. |
| **Notifikasi (WA & Email)** | Siap Pasang | Adapter **Fonnte/Wablas** (WhatsApp) dan **Resend** (Email Invoice) tinggal diisi token/domain klien. |
| **Keamanan & Anti-Spam** | Siap | Fail-closed `APP_ENV=production`, rate limit Upstash Lua atomik, Cloudflare Turnstile, verifikasi SHA-512 webhook (bebas PII), `timingSafeEqual` cron, streaming JSON limit, validasi magic-byte upload, CSP & security headers. |
| **SEO & Social Preview** | Siap | `robots.txt`, `sitemap.xml` (dinamis sesuai domain produksi), dan kartu `opengraph-image` 1200×630. |

---

## 🧭 Alur Setup Go-Live (5 Langkah Singkat)

1. **Database Supabase (1×)**
   - Buat project Supabase baru (region `ap-southeast-1`).
   - Jalankan **1 file** **`supabase/bootstrap_all.sql`** di **SQL Editor**.
   - Aktifkan **Confirm email** di *Authentication → Providers → Email*.

2. **Environment Variables**
   - Salin daftar lengkap dari **[.env.example](./.env.example)**.
   - Set **`APP_ENV=production`** secara eksplisit (wajib untuk Go-Live; mode simulasi otomatis mati & endpoint beta mengembalikan `404`).
   - Isi kredensial live klien: Supabase, **Midtrans** (`MIDTRANS_SERVER_KEY`), **WhatsApp** (`WHATSAPP_API_TOKEN`), **Resend** (`INVOICE_EMAIL_ENABLED=true`, `RESEND_API_KEY`, `INVOICE_FROM_EMAIL`), **Upstash Redis**, **Cloudflare Turnstile**, `CRON_SECRET`, dan `TRUST_PROXY_HEADERS=true` (khusus VPS Caddy/Nginx).

3. **Akun Owner Pertama**
   - Daftar akun di web dengan email owner → verifikasi email.
   - Jalankan SQL promosi owner di **[docs/HANDOVER.md (Bagian 3)](./docs/HANDOVER.md#3-promosikan-akun-owner--admin-pertama)**.
   - Login kembali, lalu atur status toko, alamat pickup, tarif Kurir In-House, dan batas waktu QRIS di **`/admin/settings`**.

4. **Webhook & Cron 5 Menit**
   - **Midtrans Dashboard:** Arahkan Payment Notification URL ke `https://domain-anda.id/api/webhooks/payment`.
   - **Cron Kedaluwarsa Pesanan:** Vercel Hobby hanya mendukung cron harian; pasang pemicu tiap 5 menit ke `/api/cron/expire-orders` (contoh copy-paste Supabase `pg_cron`, Upstash QStash, atau VPS `crontab` tersedia di **[docs/HANDOVER.md](./docs/HANDOVER.md)**).

5. **Uji Transaksi Asli (Smoke Test)**
   - Lakukan 1 order QRIS nominal kecil → pastikan status berubah otomatis ke `Baru`, stok berkurang, email invoice terkirim, dan notifikasi WA tercatat.

---

## 📚 Daftar Dokumen

- **[docs/HANDOVER.md](./docs/HANDOVER.md)** — Panduan lengkap Go-Live, konfigurasi Midtrans/Resend/WA/Upstash/Turnstile, cron 5 menit, dan deploy VPS Docker + Caddy.
- **[docs/UAT_CHECKLIST.md](./docs/UAT_CHECKLIST.md)** — Daftar skenario pengujian UAT & verifikasi live.
- **[README.md](./README.md)** — Ringkasan fitur, arsitektur, dan quick-start lokal.
- **[.env.example](./.env.example)** — Template seluruh environment variable.
- **[supabase/bootstrap_all.sql](./supabase/bootstrap_all.sql)** — File SQL tunggal untuk setup project Supabase baru.
