# Panduan Serah Terima & Go-Live — Patawi BrewSpace

Dokumen ini adalah satu-satunya panduan resmi untuk memasang dan menjalankan **Patawi BrewSpace** di Production (baik di **Vercel Hobby/Pro** maupun **VPS Ubuntu + Docker/Caddy**).

---

## 1. Mode Staging (Demo) vs Production (Live)

Aplikasi menggunakan pola adapter berbasis environment variable (`src/lib/config/env.ts`).

- **Mode Demo / Staging (`APP_ENV=staging`):** Boleh memakai `PAYMENT_DRIVER=simulator` (tersedia tombol simulasi pembayaran QRIS untuk demo), `WHATSAPP_DRIVER=mock_preview`, `RATE_LIMIT_DRIVER=memory`, dan `TURNSTILE_ENABLED=false`.
- **Mode Production (`APP_ENV=production`):** Validasi *fail-closed* aktif. Server menolak boot jika:
   - `APP_ENV=production` **wajib diset eksplisit** saat runtime `NODE_ENV=production` (default `'staging'` ditolak)
   - `PAYMENT_DRIVER` masih `simulator`, `midtrans_sandbox`, atau `xendit` (wajib **`midtrans`**)
   - `MIDTRANS_IS_PRODUCTION` bukan `true` atau `MIDTRANS_SERVER_KEY` kosong
   - `RATE_LIMIT_DRIVER=memory` atau kredensial Upstash kosong
   - `TURNSTILE_ENABLED=false` atau key Turnstile kosong
   - `WHATSAPP_DRIVER=mock_preview` (kecuali `ALLOW_MOCK_WHATSAPP=true`) atau `WHATSAPP_API_TOKEN` kosong
   - `CRON_SECRET` kurang dari 32 karakter
   - `INVOICE_EMAIL_ENABLED=true` namun `RESEND_API_KEY` kosong atau `INVOICE_FROM_EMAIL` tidak valid

---

## 2. Setup Database & Storage di Supabase (Wajib Urut!)

1. Buat project Supabase baru di region **`ap-southeast-1` (Singapore)**.
2. Buka **SQL Editor**, lalu **untuk project Supabase baru**, cukup salin & jalankan **1 file ini sekali**:
   - **`supabase/bootstrap_all.sql`** *(sudah menggabungkan seluruh migrasi `001`–`010`: schema, seed katalog 2026, RLS & security hardening, bucket **`product-images`**, cleanup demo Jakarta/JNE, tabel `user_addresses` & preferensi seduh, serta grant `order_status_logs`).*
   *(Jika Anda memperbarui database lama yang sudah berjalan sebagian, tetap tersedia file individual `supabase/migrations/001`–`010`.)*
3. Aktifkan keamanan Auth di **Authentication → Providers → Email** & **Authentication → Settings**:
   - **Confirm email:** `ON`
   - **Minimum password length:** `8` karakter
   - **Leaked password protection (HaveIBeenPwned):** `ON` *(disarankan untuk produksi)*
4. Catat kredensial untuk Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL` (Project URL)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (anon public key)
   - `DATABASE_URL` (**Transaction Pooler port `6543`** — wajib untuk Vercel Serverless)

---

## 3. Promosikan Akun Owner / Admin Pertama

1. Buka website → daftar akun baru dengan email resmi owner → klik tautan verifikasi di email.
2. Jalankan SQL berikut di Supabase **SQL Editor**:
   ```sql
   update public.user_profiles
   set role = 'owner',
       member_status = 'active',
       member_tier = 'wholesale',
       approved_at = now()
   where email = 'email-owner@domain-anda.id';
   ```
3. Logout lalu login kembali, kemudian buka `/admin` dan **`/admin/settings`** untuk mengatur status buka/tutup toko, alamat pickup, tarif Kurir In-House, COD pickup, dan durasi kedaluwarsa QRIS langsung dari dashboard.

*(Untuk menambah akun admin lain, jalankan query yang sama dengan `role = 'admin'`.)*

---

## 4. Environment Variables (Vercel / VPS)

Salin seluruh daftar dari [`.env.example`](../.env.example). Variabel wajib untuk Production:

```env
APP_ENV=production
APP_BASE_URL=https://domain-anda.id

NEXT_PUBLIC_SUPABASE_URL=https://PROJECTREF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=anon_key_production
DATABASE_URL=postgresql://postgres.PROJECTREF:PASSWORD@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres

PAYMENT_DRIVER=midtrans
MIDTRANS_SERVER_KEY=Mid-server-LIVE-KEY
# Opsional (hanya jika mengaktifkan Midtrans Snap di sisi klien):
# NEXT_PUBLIC_MIDTRANS_CLIENT_KEY=Mid-client-LIVE-KEY
MIDTRANS_IS_PRODUCTION=true

WHATSAPP_DRIVER=fonnte
WHATSAPP_API_TOKEN=token_fonnte_production
# Jika memakai Wablas, isi sesuai subdomain cluster akun Anda:
WABLAS_BASE_URL=https://pati.wablas.com

INVOICE_EMAIL_ENABLED=true
RESEND_API_KEY=re_xxxxxxxx
INVOICE_FROM_EMAIL=noreply@domain-anda.id

# Opsional: set hanya jika deploy di belakang reverse proxy yang menimpa X-Real-IP (mis. Caddy)
TRUST_PROXY_HEADERS=true
# Opsional: email tujuan peringatan late-payment webhook
ALERT_EMAIL=owner@domain-anda.id

RATE_LIMIT_DRIVER=upstash
UPSTASH_REDIS_REST_URL=https://xxxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=upstash_token_production

TURNSTILE_ENABLED=true
NEXT_PUBLIC_TURNSTILE_SITE_KEY=site_key_production
TURNSTILE_SECRET_KEY=secret_key_production

CRON_SECRET=random_hex_64_karakter
```

Setelah mengisi/mengubah variabel `NEXT_PUBLIC_*`, wajib lakukan **Redeploy**.

---

## 5. Integrasi Layanan Pihak Ketiga

1. **Midtrans Production (QRIS Dinamis):**
   - Aktifkan fitur **QRIS** (acquirer GoPay/QRIS) di dashboard Midtrans.
   - Isi **Payment Notification URL** di *Settings → Configuration*:
     `https://domain-anda.id/api/webhooks/payment`
2. **Resend (Kirim Ulang Invoice Email):**
   - Verifikasi domain pengirim di dashboard Resend (SPF/DKIM DNS records).
   - Pastikan domain pada `INVOICE_FROM_EMAIL` sama persis dengan domain terverifikasi.
3. **Cloudflare Turnstile (Anti-Bot Checkout):**
   - Buat widget baru dengan hostname domain produksi Anda.
4. **Upstash Redis (Rate Limit):**
   - Buat database Redis di region `ap-southeast-1` (Singapore).
5. **WhatsApp Gateway (Fonnte / Wablas):**
   - Pastikan nomor pengirim terhubung dan token aktif. Untuk Wablas, sesuaikan `WABLAS_BASE_URL` dengan subdomain dashboard Wablas akun Anda.

---

## 6. Menjalankan Cron Kedaluwarsa Pesanan Tiap 5 Menit

File `vercel.json` sengaja memakai `schedule: "0 0 * * *"` agar kompatibel dengan **Vercel Hobby** (region sudah **`sin1` Singapura**). Supaya stok pesanan belum bayar tidak terkunci hingga 24 jam, aktifkan salah satu opsi berikut:

### Opsi A — Supabase `pg_cron` + `pg_net` (Gratis, cocok dengan Vercel Hobby)
Jalankan di Supabase **SQL Editor** (ganti domain & `CRON_SECRET`):
```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'patawi-expire-orders',
  '*/5 * * * *',
  $$
  select net.http_get(
    url := 'https://domain-anda.id/api/cron/expire-orders',
    headers := jsonb_build_object('Authorization', 'Bearer GANTI_DENGAN_CRON_SECRET')
  );
  $$
);
```

### Opsi B — Upstash QStash (Gratis hingga kuota harian besar)
Buat schedule `*/5 * * * *` ke `GET https://domain-anda.id/api/cron/expire-orders` dengan header `Authorization: Bearer <CRON_SECRET>`.

### Opsi C — Vercel Pro
Ubah `schedule` di `vercel.json` menjadi `"*/5 * * * *"`.

---

## 7. Opsi Deploy Mandiri di VPS Ubuntu (Docker + Caddy SSL)

1. Arahkan DNS `A` record domain ke IP VPS dan buka port `80` & `443`.
2. Salin `.env.example` menjadi `.env`, isi seluruh variabel produksi termasuk `APP_DOMAIN=domain-anda.id`.
3. Build dan jalankan container:
   ```bash
   docker compose up -d --build
   ```
4. Pasang cron Linux (`crontab -e`) untuk kedaluwarsa pesanan tiap 5 menit:
   ```cron
   */5 * * * * curl -fsS -H "Authorization: Bearer GANTI_DENGAN_CRON_SECRET" https://domain-anda.id/api/cron/expire-orders > /dev/null
   ```

---

## 8. Checklist Akhir Sebelum Go-Live
- [ ] `supabase/bootstrap_all.sql` (atau seluruh migrasi `001`–`010`) berhasil dijalankan tanpa error.
- [ ] `APP_ENV=production` diset eksplisit dan `ALLOW_MOCK_WHATSAPP` tidak diset di produksi.
- [ ] Akun `owner` aktif & dapat membuka `/admin` serta `/admin/settings`.
- [ ] Uji 1 transaksi QRIS asli nominal kecil → status berubah otomatis ke `Baru` via webhook (dan uji 1 transaksi dengan voucher).
- [ ] Uji upload foto produk di `/admin/products` (bucket `product-images`).
- [ ] Uji tombol **Kirim Ulang Invoice** → email masuk & log tercatat di `notification_logs`.
- [ ] Uji cron `/api/cron/expire-orders` mengembalikan `401` tanpa secret dan `200` dengan `CRON_SECRET`.
- [ ] Pastikan `TEST_DATABASE_URL` live RLS test (`tests/integration/schema-rls.test.ts`) lulus di staging.
