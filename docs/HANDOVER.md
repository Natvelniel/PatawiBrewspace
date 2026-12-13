# Panduan Serah Terima & Go-Live - Patawi Coffee Roastery

Dokumen ini memandu tim **Patawi Coffee Roastery** untuk memindahkan aplikasi dari lingkungan Beta Staging ke Production, baik melanjutkan di **Vercel Pro (Jalur A)** maupun memindahkan seluruh layanan ke **Ubuntu VPS mandiri dengan Docker (Jalur B)**.

## 1. Gambaran Umum Mode Staging vs Production

Aplikasi memakai pola adapter berbasis environment variable (`src/lib/config/env.ts`). Saat `APP_ENV=production`, server menerapkan validasi ketat (*fail-closed*) dan menolak berjalan jika salah satu dari kondisi berikut masih aktif:
- `PAYMENT_DRIVER=simulator`
- `RATE_LIMIT_DRIVER=memory`
- `TURNSTILE_ENABLED=false`
- `WHATSAPP_DRIVER=mock_preview` (kecuali `ALLOW_MOCK_WHATSAPP=true` diset eksplisit untuk masa transisi)
- `CRON_SECRET` kurang dari 32 karakter

Pastikan seluruh langkah persiapan database dan rotasi kredensial di bawah ini selesai sebelum mengubah `APP_ENV` ke `production`.

---

## 2. Jalur A: Deploy Production di Vercel Pro + Supabase Production

Jalur ini paling praktis karena SSL, CDN, scaling serverless, dan jadwal cron dikelola otomatis oleh Vercel.

### Langkah 2.1: Siapkan Project Supabase Production

1. Buat project baru di Supabase (wilayah terdekat, misalnya **Singapore / ap-southeast-1**) khusus untuk Production.
2. Buka **SQL Editor** di dashboard Supabase Production, lalu jalankan file migrasi secara berurutan:
   - Pertama: isi seluruh file [`supabase/migrations/001_commercial_schema.sql`](../supabase/migrations/001_commercial_schema.sql)
   - Kedua: isi seluruh file [`supabase/migrations/002_seed_catalog.sql`](../supabase/migrations/002_seed_catalog.sql)
3. Aktifkan verifikasi email wajib di Supabase:
   - Masuk ke **Authentication -> Providers -> Email**.
   - Pastikan **Confirm email** dalam kondisi **ON**. Langkah ini wajib agar pendaftar baru tidak bisa langsung login dengan email palsu.
4. Catat kredensial Supabase Production:
   - `Project URL` -> untuk `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public key` -> untuk `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - Connection string **Transaction Pooler (port `6543`)** dari **Project Settings -> Database -> Connection string -> Transaction** -> untuk `DATABASE_URL` (wajib memakai port `6543` untuk Vercel Serverless).

### Langkah 2.2: Buat & Promosikan Akun Owner Pertama

1. Setelah aplikasi online (atau terhubung ke Supabase Production), buka halaman `/account`, pilih tab **Daftar**, lalu daftarkan email resmi pemilik/admin Patawi.
2. Buka inbox email tersebut dan klik tautan verifikasi dari Supabase.
3. Buka **SQL Editor** di Supabase Production dan jalankan query promosi peran menjadi `owner`:

```sql
update public.user_profiles
set
  role = 'owner',
  member_status = 'active',
  member_tier = 'b2b',
  approved_at = now()
where email = 'owner@patawi.id';
```

4. Logout lalu login kembali di `/account`, kemudian akses `/admin` untuk memastikan panel operasional dapat dibuka.

### Langkah 2.3: Hubungkan Repository & Custom Domain di Vercel Pro

1. Transfer atau fork repository GitHub ke akun/organisasi GitHub milik Patawi, lalu import project tersebut ke akun **Vercel Pro** milik Patawi.
2. Di **Project Settings -> Domains**, tambahkan domain utama (misalnya `patawi.id` dan `www.patawi.id`).
3. Tambahkan DNS record di registrar domain Anda sesuai instruksi Vercel:
   - `A` record untuk root domain (`@`) ke IP edge Vercel (misalnya `76.76.21.21` atau nilai terbaru yang ditampilkan di dashboard Vercel).
   - `CNAME` record untuk subdomain `www` ke `cname.vercel-dns.com` (atau target CNAME spesifik project di dashboard Vercel).
4. Tunggu propagasi DNS selesai hingga status SSL di Vercel menampilkan **Valid Configuration**.

### Langkah 2.4: Konfigurasi Environment Variables Production di Vercel

Masuk ke **Project Settings -> Environment Variables** (scope **Production**), lalu isi seluruh variabel berdasarkan `.env.example`:

```env
APP_ENV=production
APP_BASE_URL=https://patawi.id

NEXT_PUBLIC_SUPABASE_URL=https://PROJECTREF_PROD.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=anon_key_production
DATABASE_URL=postgresql://postgres.PROJECTREF_PROD:PASSWORD_PROD@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres

PAYMENT_DRIVER=midtrans
MIDTRANS_SERVER_KEY=Mid-server-LIVE-KEY
NEXT_PUBLIC_MIDTRANS_CLIENT_KEY=Mid-client-LIVE-KEY
MIDTRANS_IS_PRODUCTION=true

WHATSAPP_DRIVER=fonnte
WHATSAPP_API_TOKEN=token_fonnte_production

RATE_LIMIT_DRIVER=upstash
UPSTASH_REDIS_REST_URL=https://xxxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=upstash_token_production

TURNSTILE_ENABLED=true
NEXT_PUBLIC_TURNSTILE_SITE_KEY=site_key_turnstile_production
TURNSTILE_SECRET_KEY=secret_key_turnstile_production

CRON_SECRET=hex_acak_minimal_64_karakter
```

Setelah menyimpan variabel, lakukan **Redeploy** agar variabel `NEXT_PUBLIC_*` ikut terkompilasi ke bundle client.

### Langkah 2.5: Konfigurasi Payment Webhook & Vercel Cron

1. **Midtrans Notification URL:** Masuk ke dashboard Midtrans Production (**Settings -> Configuration**), isi **Payment Notification URL** dengan:
   `https://patawi.id/api/webhooks/payment`
2. **Vercel Cron (`/api/cron/expire-orders`):** File `vercel.json` di root repository sudah mengatur jadwal `*/5 * * * *` (setiap 5 menit) ke `/api/cron/expire-orders`. Vercel mengirim request `GET` dengan header `Authorization: Bearer <CRON_SECRET>` menggunakan nilai `CRON_SECRET` yang Anda pasang di Environment Variables Vercel. Pastikan `CRON_SECRET` di Vercel terisi agar eksekusi cron tidak ditolak (`401`).

---

## 3. Jalur B: Migrasi Mandiri ke Ubuntu VPS (Docker + Caddy SSL)

Gunakan jalur ini jika Patawi ingin meng-host aplikasi web di VPS sendiri (misalnya Ubuntu 22.04 atau 24.04) dengan tetap memakai Supabase PostgreSQL (atau PostgreSQL self-hosted).

### Langkah 3.1: Persiapan VPS & Firewall

1. Arahkan DNS `A` record domain (mis. `patawi.id`) ke IP publik VPS Anda.
2. Pastikan port `80` (HTTP untuk validasi Let's Encrypt) dan `443` (HTTPS) terbuka di firewall VPS:

```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

3. Pasang Docker Engine dan Docker Compose plugin di Ubuntu:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
```

Logout dan login SSH kembali agar hak akses grup `docker` aktif.

### Langkah 3.2: Clone Repo, Siapkan `.env`, & Build Container

1. Clone repository ke direktori kerja di VPS (misalnya `/opt/patawi`):

```bash
git clone <URL_REPO_PATAWI> /opt/patawi
cd /opt/patawi
cp .env.example .env
```

2. Edit `.env` dengan kredensial Production (sama seperti daftar di Langkah 2.4) dan tambahkan variabel `APP_DOMAIN` untuk `Caddyfile`:

```env
APP_DOMAIN=patawi.id
```

3. Pastikan file `NEXT_PUBLIC_*` sudah benar di `.env` sebelum build karena `Dockerfile` menyematkan nilai `NEXT_PUBLIC_*` pada tahap `npm run build` (`docker compose` meneruskannya via `build.args`). Jalankan stack:

```bash
docker compose up -d --build
```

4. Pantau log dan pastikan container `app` berstatus `healthy` serta `caddy` berhasil menerbitkan sertifikat SSL:

```bash
docker compose ps
docker compose logs -f caddy
curl -fsS https://patawi.id/api/health
```

Setiap kali Anda mengubah kode atau nilai `NEXT_PUBLIC_*` di `.env`, jalankan ulang:

```bash
docker compose up -d --build --remove-orphans
```

### Langkah 3.3: Setup Penjadwalan `/api/cron/expire-orders` di VPS

Karena di luar Vercel tidak ada Vercel Cron, pilih salah satu dari dua metode berikut untuk membersihkan pesanan yang melewati `expires_at` dan mengembalikan stok secara atomik setiap 5 menit.

#### Opsi 1: Systemd Timer / Crontab di Ubuntu VPS

Cara paling sederhana memakai `crontab -e` pada server VPS:

```cron
*/5 * * * * /usr/bin/curl -fsS -X POST -H "Authorization: Bearer GANTI_DENGAN_CRON_SECRET" https://patawi.id/api/cron/expire-orders > /dev/null 2>&1
```

Atau jika ingin memakai **systemd timer**, buat dua file berikut:

1. `/etc/systemd/system/patawi-expire-orders.service`:
```ini
[Unit]
Description=Expire unpaid Patawi orders
After=network-online.target

[Service]
Type=oneshot
EnvironmentFile=/opt/patawi/.env
ExecStart=/usr/bin/curl -fsS -X POST -H "Authorization: Bearer ${CRON_SECRET}" http://127.0.0.1:80/api/cron/expire-orders -H "Host: patawi.id"
```
(Disarankan langsung memanggil `https://patawi.id/api/cron/expire-orders` bila DNS sudah aktif.)

2. `/etc/systemd/system/patawi-expire-orders.timer`:
```ini
[Unit]
Description=Run Patawi order expiry every 5 minutes

[Timer]
OnBootSec=1min
OnUnitActiveSec=5min
Unit=patawi-expire-orders.service

[Install]
WantedBy=timers.target
```

Aktifkan timer:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now patawi-expire-orders.timer
sudo systemctl list-timers | grep patawi
```

#### Opsi 2: Supabase `pg_cron` + `pg_net`

Jika Anda ingin jadwal dijalankan langsung dari database Supabase Production:

1. Aktifkan ekstensi `pg_cron` dan `pg_net` di **Database -> Extensions** pada dashboard Supabase.
2. Jalankan SQL berikut di **SQL Editor** (ganti domain dan nilai `CRON_SECRET`):

```sql
select cron.schedule(
  'patawi-expire-orders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://patawi.id/api/cron/expire-orders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer GANTI_DENGAN_CRON_SECRET'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

---

## 4. Checklist Rotasi Secret Wajib Saat Go-Live

Ganti seluruh kunci berikut dengan kredensial Production yang baru. Jangan pernah memakai ulang secret dari lingkungan Beta Staging di Production:

| Variabel / Kunci | Sumber Kredensial | Tindakan Wajib |
|---|---|---|
| `DATABASE_URL` | Supabase Production | Buat project Supabase baru, pakai password DB baru dan Transaction Pooler port `6543`. |
| `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Production | Ambil dari **Project Settings -> API** pada project Production. |
| `CRON_SECRET` | Internal (Generate Sendiri) | Generate string acak minimal 32 karakter (disarankan 64 char hex: `openssl rand -hex 32`). |
| `MIDTRANS_SERVER_KEY` & `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY` | Midtrans Production | Ambil Live Keys atas nama usaha Patawi; set `MIDTRANS_IS_PRODUCTION=true` dan `PAYMENT_DRIVER=midtrans`. |
| `WHATSAPP_API_TOKEN` | Fonnte / Wablas | Daftarkan nomor WA resmi toko, isi token aktif, dan set `WHATSAPP_DRIVER=fonnte` (atau `wablas`). |
| `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` | Upstash Console | Buat database Redis baru untuk Production; set `RATE_LIMIT_DRIVER=upstash`. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile | Daftarkan domain produksi (`patawi.id`), ambil Site & Secret Key baru, set `TURNSTILE_ENABLED=true`. |

---

## 5. Panduan Finishing Aset, Copywriting & Tarif Ongkir

Setelah infrastruktur Production berjalan, tim Patawi dapat melengkapi konten komersial tanpa mengubah logika transaksi:

### 5.1 Mengganti Foto Produk & Logo

- **Aturan Keamanan URL Gambar (`src/lib/validators/common.ts`):** Sistem hanya menerima URL gambar dari:
  1. Path lokal di dalam folder `public/img/` (contoh: `/img/fijne.png`, tanpa `..` atau query string), atau
  2. URL HTTPS dari bucket publik Supabase Storage milik project Anda (`https://<PROJECTREF>.supabase.co/storage/v1/object/public/<bucket>/<file>`).
- **Cara Praktis Tanpa Redeploy:** Upload foto produk resolusi optimal (disarankan WebP/JPEG rasio 1:1 atau 4:3, ukuran di bawah 300 KB) ke **Supabase Storage** (buat bucket `products` dengan akses **Public**), lalu tempel URL publiknya pada kolom gambar di `/admin/products`.
- **Mengganti Aset Lokal:** Untuk mengganti ikon browser/app (`src/app/icon.svg`) atau gambar bawaan di `public/img/` (`fijne.svg`, `mazzel.svg`, `robusta.svg`, `placeholder-bean.svg`), ganti file terkait lalu deploy ulang.

### 5.2 Memperbarui Deskripsi, Catatan Rasa & Harga

- Login sebagai Admin/Owner, lalu buka `/admin/products`.
- Klik **Edit** pada masing-masing produk untuk memperbarui nama, deskripsi, *tasting notes*, harga Regular, dan harga Member.
- Untuk menambah atau mengurangi stok sangrai harian, selalu gunakan tombol **Adjust Stok** agar setiap perubahan tercatat sebagai delta pada buku besar `/admin/stock-logs`.

### 5.3 Mengatur Alamat Kedai, Jam Operasional & Tarif Ongkir

- **Status Buka / Tutup Toko:** Dapat diubah cepat dari panel `/admin` (Switch Buka/Tutup beserta pesan penutupan untuk pengunjung).
- **Alamat Pick-up & Tarif Ongkir Aktual:** Pengaturan `shipping_config` dan `payment_config` tersimpan di tabel `public.store_settings`. Sesuaikan tarif flat kurir in-house, daftar kode pos layanan lokal Purwokerto, serta tarif per kg ekspedisi (`banyumas`, `jateng`, `jawa`, `luar_jawa`) melalui endpoint `PATCH /api/admin/settings` atau langsung lewat pembaruan JSON pada tabel `public.store_settings` di Supabase SQL Editor.
