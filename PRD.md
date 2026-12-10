# Product Requirements Document (PRD)
# ☕ Patawi Coffee Roastery — Commercial-Ready Platform & Beta Handover Blueprint

**Versi Dokumen:** 2.1 (Complete Beta-to-Production Blueprint)  
**Tanggal:** 10 Desember 2026  
**Model Eksekusi:** Builder membangun **Complete Working Beta (Vercel Staging + Supabase)** → Pihak Patawi melakukan **Production Finishing & Go-Live**  
**Target Deployment Awal:** Vercel (Staging/Preview untuk Beta Test → Vercel Pro / Custom Domain untuk Live)  
**Target Portabilitas Klien:** Custom Domain (Vercel) atau Migrasi Mandiri ke VPS (Docker)  
**Database & Auth:** PostgreSQL (Supabase)

---

## 1. Ringkasan Eksekutif & Model Kolaborasi

### 1.1 Tujuan Produk
Membangun aplikasi web *mobile-first* untuk **Patawi Coffee Roastery** (Purwokerto Utara, Banyumas) yang mencakup etalase e-commerce publik, **QR Menu digital (`/menu`)**, program **Member terverifikasi** (B2B/kafe/reseller & pelanggan loyal), serta **Panel Operasional Admin** untuk mengelola pesanan, inventaris stok, harga, persetujuan member, dan ringkasan laporan penjualan.

### 1.2 Strategi "Complete Working Beta → Client Production Finishing"
Dokumen ini dirancang khusus untuk skenario penyerahan di mana:
1. **Peran Builder (Anda):** Membangun sistem **yang utuh, fungsional penuh, dan terhubung ke database PostgreSQL asli** (bukan sekadar mockup atau demo `localStorage` palsu), sehingga Anda dapat **menguji seluruh alur secara manual dan menilai UI/UX end-to-end** di Vercel Staging.
2. **Peran Pihak Patawi Brewspace (Klien):** Melakukan *finishing* komersial tanpa harus merombak arsitektur atau logika bisnis:
   - Memasukkan kredensial produksi berbayar/legal (Midtrans/Xendit Live atas nama PT/pemilik, WhatsApp Gateway, Upstash Redis, Turnstile).
   - Mengunggah foto produk asli, copywriting final, dan tarif ongkir aktual.
   - Menghubungkan **custom domain** di Vercel Pro, atau memindahkan seluruh aplikasi ke **VPS pribadi (Docker + Reverse Proxy)** kapan saja tanpa menulis ulang logika bisnis.

---

## 2. Audit Kritis & Kekurangan Sistem Sebelumnya (v1.x)

Berdasarkan audit terhadap arsip kode sebelumnya (`main.go`, `handlers.go`, `001_initial_schema.sql`, `002_go_backend.sql`, `README.md`, `netlify.toml`, `vercel.json`), versi v1.x dinilai berada di level **MVP Prototype Internal (~26–35/100 kesiapan komersial)** dan **berbahaya jika langsung dikomersialkan**.

### 2.1 Daftar Bug Fatal, Celah Arsitektur, & Kekurangan Kritis

| ID | Keparahan | Lokasi Kode Lama | Masalah & Dampak Bisnis |
|---|---|---|---|
| **BUG-01** | 🔴 **FATAL** | `handlers.go` (`num()`, `placeOrder`) | **Bug `int` vs `float64` pada stok keranjang:** Hasil `json.Unmarshal` bertipe `float64`, tetapi pengurangan stok menulis ulang tipe `int`. Jika pembeli memesan **produk & ukuran sama dengan 2 profil gilingan berbeda** dalam 1 keranjang, item ke-2 selalu ditolak dengan `"Stok tidak cukup"`. |
| **BUG-02** | 🔴 **FATAL** | `001_initial_schema.sql` (baris 52 & 56) | **Duplikasi Policy RLS:** `create policy "products_read_all"` tertulis 2 kali; PostgreSQL langsung error saat migrasi dijalankan. |
| **BUG-03** | 🔴 **FATAL** | `handlers.go` (`createOrder`) & `README.md` | **Celah "Free Member":** *Confirm email* dimatikan dan semua user Supabase Auth non-admin otomatis mendapat harga Member. Siapa pun bisa daftar email palsu dan membeli dengan harga member/grosir. |
| **BUG-04** | 🔴 **FATAL** | `handlers.go` (`putProducts`) | **Lost Update Stok:** Simpan produk dari admin menimpa penuh kolom `data` JSONB. Checkout yang masuk bersamaan tertimpa balik ke stok lama (*overselling*). |
| **BUG-05** | 🔴 **FATAL** | `POST /api/orders` | **Inventory DoS & Double Order:** Tanpa rate limit, anti-bot, dan `Idempotency-Key`. Bot bisa menguras stok toko dalam hitungan detik; tap ganda di HP memotong stok 2x. |
| **BUG-06** | 🔴 **FATAL** | `handlers.go` (`setStatus`) | **Tidak Ada Pembatalan, Restock, & State Machine:** Tidak ada status `Dibatalkan`/`Kedaluwarsa`, tidak ada restock otomatis saat batal/timeout, dan status bisa dimundurkan bebas (`Selesai` → `Baru`). |
| **BUG-07** | 🟠 **TINGGI** | `001_initial_schema.sql`, `placeOrder` | **Anti-Pattern JSONB Blob & Tanpa `user_id`:** Tidak ada constraint DB (`CHECK stock >= 0`), tidak ada tabel mutasi stok, dan riwayat order member hanya tersimpan di `localStorage` browser (hilang jika ganti HP). |
| **BUG-08** | 🟠 **TINGGI** | `handlers.go` (`adminOrders`) | **Tanpa Pagination:** Menarik seluruh order sepanjang masa dalam 1 request; melambat/OOM saat order bertambah. |
| **BUG-09** | 🟠 **TINGGI** | `handlers.go` (`catImg`, `roasts`, `methods`, `putProducts`) | **Aturan Ter-hardcode & Validasi Bocor:** Kategori, roast, ukuran (`200/500/1000`), dan metode kirim di-hardcode di Go; harga `Rp 0` dan `M > R` lolos; nomor WA `0------` lolos; `delProduct` melakukan *hard delete* tanpa cek 404. |
| **BUG-10** | 🟠 **TINGGI** | `README.md` (Demo Mode) | **Mode Demo `localStorage` Palsu:** Menguji demo `localStorage` tidak menguji database/konkurensi asli, dan berbahaya jika fallback aktif diam-diam di produksi dengan kredensial hardcoded. |
| **BUG-11** | 🟡 **SEDANG** | `main.go` (`verify`, `isOpen`, `/health`) | `isOpen` *fail-open* (`true` saat DB error); `/health` tidak cek DB; `verify()` membuat `http.Client` baru tiap miss tanpa `singleflight`; tidak ada HTTP timeouts, `SetTrustedProxies`, `TrimSpace` CORS, maupun *graceful shutdown*. |
| **BUG-12** | 🔴 **BLOCKER REPO** | Struktur ZIP | `frontend/src/`, aset `/public/img/*.png`, `.env.example`, dan `go.sum` hilang dari arsip; file menumpuk rata di root sehingga konflik dengan `netlify.toml` dan `Dockerfile`. |

---

## 3. Batas Tanggung Jawab (Scope Builder vs Scope Finishing Patawi)

Pembagian tegas ini mencegah pekerjaan terbuang sekaligus memastikan aplikasi **100% siap dinilai secara fungsional & UI/UX** saat Beta Test:

| Area | Tanggung Jawab **Builder (Anda — Versi Beta Utuh)** | Tanggung Jawab **Pihak Patawi (Finishing Go-Live)** |
|---|---|---|
| **UI / UX & Frontend** | Seluruh halaman publik, QR Menu, keranjang, checkout, pelacakan order, akun member, & panel admin selesai, responsif mobile-first, pakai seed 14 varian + placeholder gambar yang rapi. | Mengganti foto produk asli, logo resolusi tinggi, copywriting final, alamat/jam operasional kedai. |
| **Database & Migrasi** | Skema SQL v2 ternormalisasi + RLS + Seed data 14 varian + akun uji Admin & Member siap di Supabase Staging. | Membuat project Supabase Production & menjalankan file SQL migrasi yang sama (atau clone DB). |
| **Logika Transaksi & Stok** | Checkout atomik (`FOR UPDATE`), bebas bug multi-grind, idempotency key, delta stok, mutasi stok, state machine + batal/restock. | Tidak perlu diubah; langsung siap pakai. |
| **Payment Gateway** | Menyediakan **Adapter Pattern** (`simulator` / `midtrans_sandbox`) agar UI bayar, webhook paid, & expired restock **bisa dites penuh secara manual**. | Mendaftar Midtrans/Xendit legal usaha, lalu isi `PAYMENT_DRIVER=midtrans` + Live Keys di `.env`. |
| **Notifikasi WhatsApp / Email** | Menyediakan **Adapter `mock_preview`** + halaman **Beta Notification Log** di UI agar isi pesan & UX dapat ditinjau. | Daftar Fonnte/Wablas/Resend, isi `WHATSAPP_DRIVER=fonnte` + API Token di `.env`. |
| **Keamanan & Rate Limit** | Rate limiter + Turnstile sudah terpasang dengan mode fallback lokal/testing saat `APP_ENV=staging`. | Daftar Upstash Redis & Cloudflare Turnstile domain asli, aktifkan di `.env` produksi. |
| **Hosting & Domain** | Siap deploy di **Vercel Staging** + tersedia `Dockerfile` & `docker-compose.yml` + `HANDOVER.md`. | Upgrade ke **Vercel Pro** + pasang **Custom Domain**, atau deploy ke **VPS pribadi**. |

---

## 4. Rancangan Arsitektur Sistem (Beta-Testable, Vercel-First, VPS-Ready)

### 4.1 Rekomendasi Stack Utama (*Best Case* untuk Serah Terima)

#### 🏆 Pilihan Utama (Direkomendasikan): **Next.js (App Router, TypeScript, Tailwind) + Supabase**
Alasan strategis untuk model kerja Anda & Patawi:
1. **Paling Mudah Dipoles Pihak Patawi:** Tim eksternal/klien di Indonesia jauh lebih mudah merawat dan memoles UI pada 1 codebase **TypeScript / Next.js** dibanding gabungan React Vite + Go Serverless (`pgx` SimpleProtocol).
2. **Satu Repo & Satu Perintah Uji Lokal:** `npm run dev` menjalankan UI, API Route Handlers (`/api/*`), dan Simulator Webhook sekaligus untuk uji UI/UX cepat.
3. **Zero Mismatch Tipe Data:** Validasi **Zod** dipakai bersama di form frontend & API backend (menghilangkan total kelas bug seperti `int` vs `float64`).
4. **SEO & Share Link Preview:** Halaman katalog & `/menu` ter-render SSR/ISR — penting saat tautan toko dibagikan ke WhatsApp atau Instagram.
5. **Tetap Portabel ke VPS:** Tinggal build Docker (`next start`) di belakang Nginx/Caddy jika klien pindah dari Vercel ke VPS.

#### ⚙️ Alternatif (Jika Klien Mewajibkan Go): **React Vite + Vercel Go Serverless (`/api/index.go`) + Supabase**
- Wajib memakai **Supabase Transaction Pooler (`port 6543`)** dengan `pgx.QueryExecModeSimpleProtocol`, `MaxConns: 2`, singleton `sync.Once`, verifikasi JWT stateless (`golang-jwt/v5` + JWKS), dan `cmd/server/main.go` terpisah untuk migrasi ke VPS Docker.

### 4.2 Pola "Adapter Mode" (`APP_ENV=staging` vs `APP_ENV=production`)

Agar aplikasi **bisa dites manual tanpa uang asli** saat Beta, namun **aman dari mode demo palsu** saat Live:

1. **`PAYMENT_DRIVER`** (`simulator` | `midtrans` | `xendit`)
   - Pada mode `simulator` (hanya diizinkan jika `APP_ENV !== 'production'`): Checkout membuat transaksi dengan status `Menunggu Pembayaran` dan membuka halaman `/orders/[id]` yang menampilkan **Panel Simulasi Pembayaran (Beta)** berisi 3 tombol nyata yang menembak endpoint webhook internal bertanda tangan test:
     - **"Simulasi Bayar Berhasil (QRIS)"** → memicu webhook paid → status jadi `Baru`.
     - **"Simulasi Kedaluwarsa"** → memicu expire → status `Kedaluwarsa` + stok kembali ke DB.
     - **"Batalkan Pesanan"** → status `Dibatalkan` + stok kembali ke DB.
   - **Hard Guard Produksi:** Jika `APP_ENV=production` dan `PAYMENT_DRIVER=simulator`, server **menolak startup (fail-fast)** agar mode simulasi tidak pernah aktif di toko live!
2. **`WHATSAPP_DRIVER`** (`mock_preview` | `fonnte` | `wablas`)
   - Pada `mock_preview`, pesan yang seharusnya terkirim ke WhatsApp pembeli disimpan ke tabel `notification_logs` (dan tampil di panel Admin → *Log Notifikasi Beta*) agar Anda & klien bisa mengecek template pesan & UX-nya.
3. **`RATE_LIMIT_DRIVER`** (`memory` | `upstash`)
   - Beta test di lokal/staging dapat memakai `memory` tanpa setup Redis eksternal; produksi memakai `upstash` (HTTP REST, stateless).
4. **`TURNSTILE_ENABLED`** (`false` | `true`)
   - Beta test dapat dimatikan atau memakai *Cloudflare Turnstile Always-Pass Testing Key*; produksi wajib `true` dengan key domain asli.

### 4.3 Diagram Arsitektur Sistem

```mermaid
flowchart TD
    User["Pembeli / Member / Admin (Mobile & Desktop)"] -->|"HTTPS"| Edge["Vercel Edge / Reverse Proxy VPS"]
    Edge -->|"SSR / Static UI"| UI["Web App (Catalog, QR Menu, Checkout, Admin)"]
    Edge -->|"/api/* Requests"| API["Stateless API Layer"]

    API -->|"Stateless JWT Verification (JWKS)"| Auth["Supabase Auth"]
    API -->|"RATE_LIMIT_DRIVER: memory / upstash"| RL["Rate Limiter"]
    API -->|"Transactional SQL (Port 6543 Pooler)"| DB["PostgreSQL (Supabase / Self-Hosted)"]
    API -->|"PAYMENT_DRIVER: simulator / midtrans / xendit"| PG["Payment Adapter"]
    API -->|"WHATSAPP_DRIVER: mock_preview / fonnte"| Notif["Notification Adapter"]

    PG -->|"Signed Webhook"| API
    Cron["Vercel Cron / Supabase pg_cron"] -->|"POST /api/cron/expire-orders"| API
    UI -.->|"Realtime Stock & Order Updates (Read-Only)"| DB
```

### 4.4 Struktur Direktori Proyek Target

**Untuk Opsi Utama (Next.js App Router + Supabase):**
```text
patawi-coffee-roastery/
├── src/
│   ├── app/
│   │   ├── (public)/               # Katalog (/), Detail Produk, /menu (QR Menu), /cart, /checkout
│   │   ├── orders/[id]/            # Pelacakan order + Simulator/Pembayaran QRIS
│   │   ├── account/                # Login, Register, Status Member, Riwayat Order (user_id)
│   │   ├── admin/                  # Dashboard, Orders, Products, Stock Ledger, Members, Settings, Beta Logs
│   │   └── api/                    # Route Handlers (/health, /catalog, /orders, /webhooks, /cron, /admin/*)
│   ├── components/                 # UI Components (mobile-first, cart drawer, status badges)
│   ├── lib/
│   │   ├── db/                     # Drizzle/Postgres client (port 6543, prepare: false) + schema
│   │   ├── auth/                   # Verifikasi JWT & guard RBAC (customer/member/admin)
│   │   ├── adapters/               # payment.ts, whatsapp.ts, ratelimit.ts, turnstile.ts
│   │   ├── services/               # checkout.ts, inventory.ts, orderState.ts
│   │   └── validators/             # Zod schemas (shared client & server)
├── public/img/                     # Asset gambar kopi (fijne.png, mazzel.png, robusta.png, placeholder)
├── supabase/
│   └── migrations/                 # 001_commercial_schema.sql, 002_seed_catalog.sql
├── docs/
│   ├── HANDOVER.md                 # Panduan deploy Vercel, Custom Domain, Migrasi VPS
│   └── UAT_CHECKLIST.md            # Skenario uji manual UI/UX & fungsional
├── .env.example                    # Dokumentasi seluruh env var (Staging & Production)
├── Dockerfile                      # Untuk migrasi ke VPS klien
├── docker-compose.yml              # Stack mandiri VPS (App + Nginx/Caddy)
├── vercel.json                     # Konfigurasi Vercel Cron
└── PRD.md
```

---

## 5. Spesifikasi UI/UX & Inventaris Layar (Untuk Penilaian Manual)

Seluruh antarmuka dirancang **mobile-first** (nyaman dipakai dengan satu tangan di smartphone dengan bottom navigation / sticky cart bar, sekaligus rapi di desktop untuk panel admin), mempertahankan palet khas **Patawi Coffee Roastery** (`#3E2723` Espresso, `#D99B52` Caramel, `#F5EDE4` Cream, font `Playfair Display` + `Inter`).

### 5.1 Daftar Halaman & Alur UX

| Rute | Pengguna | Fitur & Fokus Penilaian UI/UX |
|---|---|---|
| `/` | Publik / Member | Hero status toko (Buka/Tutup), banner harga Member aktif (jika login & approved), filter Kategori & Roast Level, pencarian instan, kartu produk dengan preview harga & badge stok habis/menipis, modal/sheet pilih ukuran & profil gilingan. |
| `/menu` | Pengunjung Kedai | **QR Menu Digital** ultra-ringkas & cepat dimuat, dikelompokkan per kategori, menampilkan harga Regular & Member, indikator *Ready Stock* real-time, dan tombol *"Pesan Sekarang"* langsung masuk keranjang. |
| `/cart` & `/checkout` | Pembeli | Rincian keranjang (mendukung item sama dengan gilingan berbeda), ubah qty real-time, form alamat + validasi format WA, pilih metode kirim (Self Pick-up / Kurir In-House / Ekspedisi + estimasi ongkir), ringkasan subtotal + ongkir + grand total, tombol checkout dengan state loading & proteksi double-submit (`Idempotency-Key`). |
| `/orders/[id]` | Pembeli | Halaman resi & pelacakan pesanan (diakses via link + token rahasia di URL/query atau `user_id` jika login). Menampilkan timeline status visual, rincian item, info resi pengiriman, batas waktu bayar (*countdown timer*), tombol **Bayar Sekarang** (atau **Panel Simulasi Bayar** saat `PAYMENT_DRIVER=simulator`). |
| `/account` | Customer / Member | Login & Register (wajib verifikasi email), badge status keanggotaan (`Regular` / `Menunggu Approval` / `Member Aktif`), tombol *Ajukan Keanggotaan Member/B2B*, serta tab **Riwayat Pesanan Saya** (tersinkronisasi antar perangkat via `user_id`). |
| `/admin` | Admin / Owner | Ringkasan hari ini (pesanan baru, omzet, stok kritis), switch cepat **Buka / Tutup Toko** dengan alasan opsional (mis. *"Sedang full roasting"*). |
| `/admin/orders` | Admin | Daftar pesanan dengan **search, filter status, filter tanggal, dan pagination**. Badge `MEMBER` / `REGULAR` + status bayar (`PAID`/`UNPAID`), tombol aksi valid sesuai *state machine*, modal input No. Resi saat `Dikirim`, dan modal alasan saat `Dibatalkan` (otomatis restock). |
| `/admin/products` | Admin | Tambah/edit metadata & harga produk/varian (tanpa kolom stok agar tidak menimpa checkout), arsipkan (*soft delete*), dan tombol cepat **Adjust Stok (+/-)** dengan wajib isi alasan. |
| `/admin/stock-logs` | Admin | **Buku Besar Mutasi Stok** — tabel kronologis setiap penambahan/pengurangan stok (oleh checkout, batal, expired, atau penyesuaian admin). |
| `/admin/members` | Owner / Admin | Daftar pendaftar Member yang mengajukan aktivasi harga khusus, tombol **Setujui** / **Tangguhkan**. |
| `/admin/beta-logs` | Beta Tester | *(Tampil hanya saat `APP_ENV !== 'production'`)* Menampilkan log notifikasi WhatsApp/Email yang disimulasikan (`mock_preview`) untuk review teks & UX. |

---

## 6. Rancangan Database Schema (PostgreSQL Ternormalisasi)

### 6.1 Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    USER_PROFILES ||--o{ ORDERS : places
    CATEGORIES ||--o{ PRODUCTS : classifies
    ROAST_LEVELS ||--o{ PRODUCTS : describes
    PRODUCTS ||--o{ PRODUCT_VARIANTS : has
    PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : ordered_in
    PRODUCT_VARIANTS ||--o{ STOCK_MOVEMENTS : tracks
    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o{ ORDER_STATUS_LOGS : logs
    ORDERS ||--o{ PAYMENT_WEBHOOK_EVENTS : receives

    USER_PROFILES {
        uuid id PK
        text email
        text full_name
        text phone_wa
        text role
        text member_status
        text member_tier
    }
    PRODUCTS {
        text id PK
        text category_id FK
        text roast_id FK
        text name
        text image_url
        boolean is_active
        int version
    }
    PRODUCT_VARIANTS {
        uuid id PK
        text product_id FK
        text sku UK
        int size_grams
        int weight_grams
        int price_regular
        int price_member
        int stock
        int version
    }
    ORDERS {
        text id PK
        uuid user_id FK
        text token_hash
        text idempotency_key UK
        text status
        text payment_status
        int grand_total
        timestamptz expires_at
    }
```

### 6.2 Spesifikasi Tabel & Constraint Produksi

1. **`public.user_profiles`**
   - `id uuid primary key references auth.users(id) on delete cascade`
   - `email text not null`, `full_name text not null default ''`, `phone_wa text`
   - `role text not null default 'customer' check (role in ('customer', 'admin', 'owner'))`
   - `member_status text not null default 'none' check (member_status in ('none', 'pending', 'active', 'suspended'))`
   - `member_tier text not null default 'regular'`, `business_name text` *(nama kafe/usaha untuk B2B)*
   - `approved_by uuid references auth.users(id)`, `approved_at timestamptz`
   - `created_at`, `updated_at timestamptz`

2. **`public.categories` & `public.roast_levels`**
   - `id text primary key`, `name text not null`, `default_image_url text`, `sort_order int not null default 0`, `is_active boolean not null default true`.

3. **`public.products`**
   - `id text primary key`, `category_id text references categories(id)`, `roast_id text references roast_levels(id)`
   - `name text not null`, `description text not null default ''`, `tasting_notes text not null default ''`, `image_url text not null`
   - `is_active boolean not null default true`, `deleted_at timestamptz`, `version int not null default 1`
   - `created_at`, `updated_at timestamptz`

4. **`public.product_variants`**
   - `id uuid primary key default gen_random_uuid()`
   - `product_id text not null references products(id) on delete restrict`
   - `sku text unique not null`
   - `size_grams int not null check (size_grams > 0)`
   - `weight_grams int not null check (weight_grams >= size_grams)`
   - `price_regular int not null check (price_regular > 0)`
   - `price_member int not null check (price_member > 0 and price_member <= price_regular)`
   - `stock int not null default 0 check (stock >= 0)`
   - `is_active boolean not null default true`, `version int not null default 1`
   - `unique (product_id, size_grams)`

5. **`public.store_settings`**
   - `key text primary key`, `value jsonb not null`, `updated_at timestamptz`
   - Key standar: `store_status` (`{"is_open": true, "closed_message": "..."}`), `shipping_config`, `payment_config` (`{"allow_cod_pickup": true, "payment_expiry_minutes": 30}`).

6. **`public.orders`**
   - `id text primary key` (format `PTW-YYYYMMDD-XXXXXX`)
   - `user_id uuid references auth.users(id) on delete set null`
   - `token_hash text not null` *(index `orders_token_hash_idx`)*
   - `idempotency_key text unique not null`
   - `customer_name text not null`, `customer_wa text not null`
   - `shipping_method text not null`, `shipping_address text not null`, `shipping_area_code text`
   - `courier_name text`, `tracking_number text`
   - `is_member_pricing boolean not null default false`
   - `subtotal int not null check (subtotal > 0)`, `shipping_cost int not null default 0`, `discount_total int not null default 0`, `grand_total int not null check (grand_total >= 0)`
   - `status text not null check (status in ('Menunggu Pembayaran','Baru','Diproses','Siap Diambil','Dikirim','Selesai','Dibatalkan','Kedaluwarsa'))`
   - `payment_status text not null check (payment_status in ('unpaid','paid','expired','failed','refunded'))`
   - `payment_provider text`, `payment_ref text`, `payment_url text`
   - `expires_at timestamptz`, `paid_at timestamptz`, `note text not null default ''`, `cancel_reason text`
   - `created_at`, `updated_at timestamptz` *(index pada `created_at desc`, `status`, `user_id`)*

7. **`public.order_items`**
   - `id uuid primary key default gen_random_uuid()`, `order_id text references orders(id) on delete cascade`
   - `product_id text references products(id)`, `variant_id uuid references product_variants(id)`
   - `product_name_snapshot text not null`, `size_grams_snapshot int not null`
   - `grind_profile text not null check (grind_profile in ('Biji Utuh','Giling Kasar','Giling Medium','Giling Halus'))`
   - `qty int not null check (qty between 1 and 100)`, `unit_price int not null check (unit_price > 0)`, `line_total int not null check (line_total > 0)`

8. **`public.stock_movements`, `public.order_status_logs`, `public.payment_webhook_events`, `public.notification_logs`**
   - `stock_movements`: mencatat setiap delta stok (`order_reserve`, `order_cancel_restock`, `order_expired_restock`, `admin_adjust`, `initial_stock`) + `balance_after` + `actor_id`.
   - `order_status_logs`: audit perubahan status order.
   - `payment_webhook_events`: `event_id text primary key` untuk menjamin idempotensi webhook.
   - `notification_logs`: menyimpan riwayat notifikasi WA/email (sangat berguna di mode `mock_preview` saat Beta Test maupun audit pengiriman di produksi).

9. **Kebijakan RLS & Keamanan Supabase:**
   - Hapus total duplikasi policy dan RPC lama yang rawan.
   - `anon` & `authenticated`: hanya boleh `SELECT` pada katalog aktif dan `store_settings`.
   - `authenticated`: boleh `SELECT` `orders` & `order_items` di mana `orders.user_id = auth.uid()`.
   - **Zero Direct Browser Write:** Seluruh mutasi data (`orders`, `product_variants`, `stock_movements`, `user_profiles.role/member_status`) **hanya** dilakukan lewat Backend API server-side.

---

## 7. Kontrak API, State Machine & Alur Transaksi

### 7.1 Endpoint API Lengkap

| Akses | Method & Path | Fungsi |
|---|---|---|
| Publik | `GET /api/health` | Mengecek app + `SELECT 1` ke PostgreSQL (`503` jika DB gagal). |
| Publik | `GET /api/catalog` | Mengembalikan kategori, roast, produk aktif + varian + status buka toko. |
| Publik | `POST /api/shipping/quote` | Menghitung ongkir dari berat item (`weight_grams * qty`) & area/kurir. |
| Publik / Member | `POST /api/orders` | Cek rate limit + Turnstile + `Idempotency-Key`. Lock `product_variants` (`ORDER BY id FOR UPDATE`), hitung total di server (harga member hanya jika `member_status = 'active'`), kurangi stok + catat `stock_movements`, generate token akses & payment URL. |
| Publik | `POST /api/orders/lookup` | Rate-limited. Cek pesanan guest berdasar `token` (hash dicocokkan di server). |
| Member | `GET /api/me` | Profil user, `role`, `member_status`, `member_tier`. |
| Member | `GET /api/me/orders` | Riwayat pesanan milik `auth.uid()` (paginated). |
| Member | `POST /api/me/member-request` | Pengajuan menjadi Member terverifikasi (isi nama usaha/kafe & no. WA). |
| Webhook | `POST /api/webhooks/payment` | Validasi signature Midtrans/Xendit (atau simulator secret jika staging), idempoten via `payment_webhook_events`, update status ke `Baru`. |
| Beta Only | `POST /api/dev/simulate-payment` | **Aktif hanya jika `APP_ENV !== 'production'` dan `PAYMENT_DRIVER === 'simulator'`**. Memicu skenario `paid` atau `expired` untuk uji manual. |
| Cron | `POST /api/cron/expire-orders` | Diproteksi `CRON_SECRET`. Ubah order lewat `expires_at` ke `Kedaluwarsa` & restock atomik. |
| Admin | `GET /api/admin/orders` | Paginated (`page`, `limit`, `status`, `q`, `from`, `to`). |
| Admin | `PATCH /api/admin/orders/[id]/status` | Validasi state machine; wajib `cancel_reason` + restock jika `Dibatalkan`; wajib `tracking_number` jika `Dikirim`. |
| Admin | `POST/PUT /api/admin/products` | Buat/edit metadata & harga produk/varian (memakai `version` optimistic lock; **tidak menyentuh stok**). |
| Admin | `PATCH /api/admin/variants/[id]/stock` | Adjust stok berbasis `delta` (`+`/`-`) + `reason` + `note` → catat ke `stock_movements`. |
| Admin | `DELETE /api/admin/products/[id]` | Soft delete (`is_active = false`, `deleted_at = now()`). |
| Admin | `GET /api/admin/stock-movements` | Riwayat mutasi stok paginated. |
| Admin | `PATCH /api/admin/members/[id]` | Approve / suspend member. |
| Admin | `PATCH /api/admin/settings` | Buka/tutup toko, toggle metode COD/pick-up, config ongkir. |
| Admin | `GET /api/admin/beta-logs` | Lihat log notifikasi `mock_preview` saat Beta Test. |

### 7.2 State Machine Status Pesanan

```mermaid
stateDiagram-v2
    [*] --> MenungguPembayaran : Checkout Online (QRIS / VA)
    [*] --> Baru : Checkout Bayar di Kedai / COD (jika aktif)

    MenungguPembayaran --> Baru : Pembayaran Lunas (Webhook / Simulator)
    MenungguPembayaran --> Kedaluwarsa : Lewat expires_at (Auto-Restock)
    MenungguPembayaran --> Dibatalkan : Dibatalkan User/Admin (Restock)

    Baru --> Diproses : Admin Proses / Roasting
    Baru --> Dibatalkan : Admin Batalkan (Restock + Alasan)

    Diproses --> SiapDiambil : Metode Self Pick-up
    Diproses --> Dikirim : Kurir / Ekspedisi (+ Input Resi)
    Diproses --> Dibatalkan : Batal Darurat (Restock + Alasan)

    SiapDiambil --> Selesai : Pesanan Diambil
    Dikirim --> Selesai : Pesanan Diterima
```

### 7.3 Alur Checkout, Payment, & Auto-Restock

```mermaid
sequenceDiagram
    participant C as Browser (Pembeli)
    participant A as API Backend
    participant R as Rate Limiter (Memory/Upstash)
    participant DB as PostgreSQL (Supabase)
    participant PG as Payment Adapter (Simulator/Midtrans)

    C->>A: POST /api/orders (Idempotency-Key, Turnstile, Cart)
    A->>R: Check Rate Limit & Verify Turnstile
    A->>DB: Cek idempotency_key (jika ada, return order lama)
    A->>DB: BEGIN TX -> Cek store_settings.is_open (fail-closed)
    A->>DB: SELECT product_variants ORDER BY id FOR UPDATE
    DB-->>A: Validasi stok >= qty & harga server (Regular/Member aktif)
    A->>DB: UPDATE product_variants SET stock = stock - qty
    A->>DB: INSERT orders, order_items, stock_movements ('order_reserve')
    A->>DB: COMMIT TX
    A->>PG: Create Payment (Simulator URL / Midtrans Snap)
    PG-->>A: payment_ref & payment_url
    A->>DB: UPDATE orders SET payment_ref, payment_url
    A-->>C: 201 Created (order_id, token, grand_total, payment_url)

    alt Pembayaran Berhasil
        PG->>A: Webhook / Simulator Paid
        A->>DB: BEGIN TX -> payment_webhook_events -> status='Baru', payment_status='paid' -> COMMIT
    else Melewati Batas Waktu (expires_at)
        A->>DB: Cron expire -> UPDATE status='Kedaluwarsa' -> Restock + stock_movements('order_expired_restock')
    end
```

---

## 8. Standar Environment, Keamanan, & Portabilitas VPS

### 8.1 Template `.env.example` (Acuan Beta vs Production)

```env
# === ENVIRONMENT MODE ===
# Gunakan "staging" saat Beta Test oleh Developer, ganti ke "production" saat Patawi Go-Live
APP_ENV=staging
APP_BASE_URL=https://patawi-beta.vercel.app

# === SUPABASE (DATABASE & AUTH) ===
NEXT_PUBLIC_SUPABASE_URL=https://PROJECTREF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=isi_anon_key
# Wajib port 6543 (Transaction Pooler) untuk Vercel Serverless!
DATABASE_URL=postgresql://postgres.PROJECTREF:PASSWORD@aws-0-REGION.pooler.supabase.com:6543/postgres

# === ADAPTER DRIVERS (BETA -> PRODUCTION) ===
# Staging: simulator / midtrans_sandbox | Production: midtrans / xendit
PAYMENT_DRIVER=simulator
MIDTRANS_SERVER_KEY=
NEXT_PUBLIC_MIDTRANS_CLIENT_KEY=
MIDTRANS_IS_PRODUCTION=false

# Staging: mock_preview | Production: fonnte / wablas
WHATSAPP_DRIVER=mock_preview
WHATSAPP_API_TOKEN=

# Staging: memory | Production: upstash
RATE_LIMIT_DRIVER=memory
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=

# Staging: false (atau testing key) | Production: true
TURNSTILE_ENABLED=false
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=

# === INTERNAL SECURITY ===
CRON_SECRET=ganti_dengan_random_hex_64_karakter
```

### 8.2 Aturan Keamanan Wajib
1. **Fail-Fast Production Guard:** Aplikasi **wajib gagal start / menolak request** jika `APP_ENV=production` tetapi `PAYMENT_DRIVER=simulator`, `TURNSTILE_ENABLED=false`, atau `RATE_LIMIT_DRIVER=memory`. Tidak ada lagi mode `localStorage` diam-diam seperti di v1.x.
2. **Validasi Input Ketat:**
   - Nomor WA dinormalisasi ke `628...` dan divalidasi panjang digit (9–15 digit angka setelah prefix).
   - Harga member harus memenuhi `0 < price_member <= price_regular`.
   - Upload/URL gambar produk divalidasi hanya menerima path lokal `/img/...` yang aman (tanpa `..`) atau domain HTTPS terpercaya (Supabase Storage bucket).
3. **Kesiapan Migrasi ke VPS (Docker Blueprint):**
   - `Dockerfile` multi-stage dengan user non-root (`nextjs` / `appuser`), `output: 'standalone'` (untuk Next.js), dan `/api/health` cek koneksi DB nyata.
   - `docker-compose.yml` menyertakan service `app` + `caddy` (atau `nginx`) dengan SSL otomatis untuk custom domain jika klien pindah ke VPS sendiri.

---

## 9. UAT Checklist (Skenario Uji Manual Beta Sebelum Serah Terima)

Sebelum proyek diserahkan ke pihak Patawi, pastikan seluruh skenario berikut lolos di Vercel Staging:

### A. Pengujian Pembeli & UI/UX
- [ ] **Multi-Grind Cart (Regresi BUG-01):** Masukkan *Fijne 200gr Biji Utuh* (qty 1) dan *Fijne 200gr Giling Halus* (qty 1) ke keranjang lalu checkout → harus **berhasil** dan stok berkurang 2.
- [ ] **QR Menu (`/menu`):** Scan QR dari HP → halaman termuat cepat, tampilan mobile nyaman, produk stok 0 ditandai *Habis*.
- [ ] **Double-Click Checkout (Idempotency):** Tekan tombol Checkout 2x cepat → hanya terbentuk **1 pesanan** dan stok hanya terpotong **1x**.
- [ ] **Simulasi Bayar Berhasil:** Checkout → buka `/orders/[id]` → klik *Simulasi Bayar Berhasil* → status berubah `Baru` + pesan notifikasi muncul di `/admin/beta-logs`.
- [ ] **Simulasi Kedaluwarsa / Batal:** Checkout → klik *Simulasi Kedaluwarsa* → status jadi `Kedaluwarsa` + **stok kembali ke angka semula** + tercatat di `/admin/stock-logs`.
- [ ] **Celah Member (Regresi BUG-03):** Daftar akun baru → konfirmasi email → login → harga yang tampil harus tetap **Regular** sampai Admin menekan *Setujui Member* di `/admin/members`.
- [ ] **Riwayat Lintas Device:** Checkout saat login sebagai Member di Chrome → login akun sama di HP/Incognito → riwayat pesanan tetap muncul.

### B. Pengujian Admin & Keamanan
- [ ] **Concurrency Edit Produk vs Checkout (Regresi BUG-04):** Checkout barang di tab 1 sementara tab 2 admin mengedit harga/nama barang yang sama → stok tetap berkurang akurat, tidak tertimpa.
- [ ] **Penyesuaian Stok Delta:** Admin tambah/kurang stok → saldo berubah dan tercatat di `stock_movements` beserta nama admin & alasannya.
- [ ] **Pagination & Filter Order:** Cek halaman `/admin/orders` dengan filter status, pencarian nomor/nama, dan perpindahan halaman.
- [ ] **Soft Delete Produk:** Hapus produk yang sudah pernah dibeli → produk hilang dari katalog publik, tetapi detail pesanan lama di `/admin/orders` & `/orders/[id]` **tetap utuh**.

---

## 10. Paket Serah Terima ke Klien (`docs/HANDOVER.md`)

Saat Beta Test selesai disetujui oleh Anda dan pihak Patawi siap mengambil alih untuk *finishing*:
1. **Panduan Jalur A (Lanjut di Vercel — Paling Mudah):**
   - Cara buat akun Vercel Pro milik Patawi + transfer/fork repo GitHub.
   - Cara pasang Custom Domain (`A` / `CNAME` record di DNS registrar).
   - Cara buat project Supabase Production + jalankan SQL migrations + buat user Owner pertama.
   - Cara ganti `.env` dari mode Beta ke Production (Midtrans/Xendit Live, Fonnte, Upstash, Turnstile).
2. **Panduan Jalur B (Pindah ke VPS Sendiri):**
   - Cara jalankan `docker compose up -d` di Ubuntu VPS + setup Caddy/Nginx reverse proxy ke domain sendiri.
   - Cara setup cron di VPS/Supabase `pg_cron` untuk endpoint `/api/cron/expire-orders`.
3. **Checklist Rotasi Secret:** Daftar seluruh kunci (`DATABASE_URL`, `CRON_SECRET`, Webhook Secret, Service Keys) yang wajib diganti oleh pihak Patawi saat Go-Live.

---

## 11. Rencana Eksekusi Pembangunan Beta

| Fase | Fokus Pekerjaan | Hasil Siap Uji |
|---|---|---|
| **Tahap 1 — Fondasi & Database** | Rapikan struktur repo, tulis `001_commercial_schema.sql` & `002_seed_catalog.sql` (14 varian Patawi), setup auth & `user_profiles`, health check DB. | Database Supabase Staging siap + seed data terisi bersih. |
| **Tahap 2 — Core API & Adapters** | API catalog, checkout atomik (`FOR UPDATE`, idempotency, multi-grind), member request/approval, admin delta stok, state machine, serta Adapter (`simulator`, `mock_preview`, `memory`). | Seluruh endpoint lulus uji API & transaksi aman. |
| **Tahap 3 — Frontend Mobile-First & Admin** | UI Katalog, QR Menu `/menu`, Cart, Checkout, Order Tracking + Panel Simulator Bayar, Account Member, & seluruh Panel Admin + Beta Logs. | Web app utuh siap uji manual UI/UX di lokal & Vercel Staging. |
| **Tahap 4 — UAT, Docker VPS, & Handover** | Eksekusi UAT Checklist (Bagian 9), automated tests logika krusial, `Dockerfile` + `docker-compose.yml`, serta penulisan `docs/HANDOVER.md`. | **Complete Working Beta** siap direview & diserahkan ke Patawi. |
