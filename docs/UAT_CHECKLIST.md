# Checklist UAT Beta - Patawi Coffee Roastery

Dokumen ini menjadi panduan pengujian manual dan otomatis sebelum aplikasi diserahkan dari tahap Beta Staging ke produksi.

## 1. Pengujian Manual Pembeli & UI/UX (PRD Bagian 9A)

Pastikan seluruh skenario berikut berjalan di lingkungan staging dengan database Supabase aktif:

- [ ] **A1. Multi-Grind Cart (Regresi BUG-01)**
  1. Buka `/` dan pilih produk *FIJNE DAG 46* ukuran `200g`, gilingan `Biji Utuh` (qty 1), lalu klik *Tambah ke Keranjang*.
  2. Buka kembali produk yang sama (*FIJNE DAG 46* `200g`), pilih gilingan `Giling Halus` (qty 1), lalu klik *Tambah ke Keranjang*.
  3. Buka tab *Keranjang* (`/?tab=cart`; rute `/cart` & `/checkout` otomatis redirect ke SPA ini) dan pastikan kedua baris tampil terpisah berdasarkan profil gilingan.
  4. Selesaikan pesanan melalui checkout SPA resmi.
  5. **Hasil yang diharapkan:** Checkout berhasil (HTTP `201`), kedua item muncul di detail pesanan `/orders/[id]`, dan stok *FIJNE DAG 46* `200g` berkurang `2`.

- [ ] **A2. QR Menu (`/menu`)**
  1. Buka `/menu` dari ponsel (atau viewport mobile `375x812`).
  2. **Hasil yang diharapkan:** Halaman termuat cepat tanpa scroll horizontal, menampilkan harga Regular dan preview harga Member, produk stok `0` ditandai *Stok Habis*, dan tombol pesan langsung memasukkan varian ke keranjang.

- [ ] **A3. Double-Click Checkout (Idempotency)**
  1. Isi keranjang dan buka `/checkout`.
  2. Lengkapi form pembeli, lalu klik ganda (*double-click*) tombol *Buat Pesanan* secara cepat.
  3. **Hasil yang diharapkan:** Hanya terbentuk **1 pesanan** (`POST /api/orders` hanya diproses sekali per `Idempotency-Key`) dan stok varian hanya terpotong 1 kali.

- [ ] **A4. Simulasi Bayar Berhasil & Log Notifikasi Beta**
  1. Setelah checkout dengan metode *Pembayaran Online*, buka halaman `/orders/[id]`.
  2. Pada Panel Simulasi Pembayaran (Beta), klik **Simulasi Bayar Berhasil (QRIS)**.
  3. Login sebagai Admin di `/account`, lalu buka `/admin/beta-logs`.
  4. **Hasil yang diharapkan:** Status pesanan berubah dari `Menunggu Pembayaran` menjadi `Baru` (`Lunas`), dan pesan konfirmasi WhatsApp mode `mock_preview` tercatat di `/admin/beta-logs`.

- [ ] **A5. Simulasi Kedaluwarsa / Batal & Auto-Restock**
  1. Catat angka stok varian sebelum order, lalu buat pesanan baru dengan *Pembayaran Online*.
  2. Pastikan stok langsung berkurang saat checkout.
  3. Buka `/orders/[id]` dan klik **Simulasi Kedaluwarsa** (atau **Batalkan Pesanan**).
  4. Buka `/admin/stock-logs`.
  5. **Hasil yang diharapkan:** Status pesanan menjadi `Kedaluwarsa` (atau `Dibatalkan`), stok varian kembali ke angka semula, dan mutasi `order_expired_restock` (atau `order_cancel_restock`) tercatat di `/admin/stock-logs`.

- [ ] **A6. Celah Member (Regresi BUG-03)**
  1. Buka `/account`, tab *Daftar*, dan daftarkan akun baru.
  2. Verifikasi email melalui link konfirmasi Supabase Auth, lalu login di `/account`.
  3. Buka `/` dan ajukan keanggotaan Member B2B di `/account`.
  4. Login sebagai Admin di jendela lain, buka `/admin/members`, lalu klik **Setujui Member**.
  5. **Hasil yang diharapkan:** Sebelum disetujui Admin (baik status `none` maupun `pending`), katalog dan checkout tetap memakai **harga Regular**. Harga Member B2B hanya aktif setelah Admin menyetujui pengajuan.

- [ ] **A7. Riwayat Pesanan Lintas Perangkat**
  1. Login sebagai Member aktif di browser desktop, lalu buat 1 pesanan.
  2. Buka browser ponsel atau mode Incognito baru (tanpa cookies/localStorage lama), login dengan akun Member yang sama, lalu buka `/account#orders`.
  3. **Hasil yang diharapkan:** Pesanan yang dibuat di desktop tetap muncul di riwayat akun pada perangkat kedua.

## 2. Pengujian Manual Admin & Keamanan (PRD Bagian 9B)

- [ ] **B1. Concurrency Edit Produk vs Checkout (Regresi BUG-04)**
  1. Di Tab 1 (Admin), buka `/admin/products`, klik *Edit* pada salah satu produk (misalnya *Fijne Arabica*) dan biarkan drawer terbuka. Pastikan tidak ada input stok di dalam drawer edit metadata produk.
  2. Di Tab 2 (Pembeli), lakukan checkout *Fijne Arabica* `200g` qty `1`.
  3. Kembali ke Tab 1 (Admin), ubah catatan rasa atau deskripsi, lalu klik *Simpan Perubahan*.
  4. Muat ulang `/admin/products`.
  5. **Hasil yang diharapkan:** Metadata produk tersimpan, sedangkan stok `200g` tetap berkurang 1 sesuai checkout dan tidak tertimpa balik ke stok lama.

- [ ] **B2. Penyesuaian Stok Delta**
  1. Di `/admin/products`, klik *Adjust Stok* pada salah satu varian.
  2. Masukkan delta (misalnya `+3`), pilih alasan penyesuaian, isi catatan mutasi, lalu simpan.
  3. Buka `/admin/stock-logs`.
  4. **Hasil yang diharapkan:** Saldo stok bertambah sesuai delta, dan buku besar mutasi mencatat delta, saldo akhir, catatan, serta email/aktor Admin.

- [ ] **B3. Pagination & Filter Order**
  1. Buka `/admin/orders`.
  2. Uji filter status (`Semua`, `Baru`, `Diproses`, dll.), pencarian berdasarkan nomor `PTW-...` atau nama pembeli, serta tombol pagination (*Muat Lebih Banyak* jika data melebihi 1 halaman).
  3. **Hasil yang diharapkan:** Daftar order tersaring akurat dan pagination berjalan tanpa error.

- [ ] **B4. Soft Delete Produk**
  1. Buat produk uji baru di `/admin/products`, beri stok awal, lalu beli produk tersebut dari sisi pembeli.
  2. Di `/admin/products`, klik tombol *Arsipkan* pada produk uji tersebut dan konfirmasi.
  3. Cek `/` dan `/menu`, lalu cek kembali halaman `/orders/[id]` dan `/admin/orders` untuk pesanan tadi.
  4. **Hasil yang diharapkan:** Produk hilang dari katalog publik `/` dan `/menu`, tetapi detail pesanan historis di `/orders/[id]` dan `/admin/orders` tetap utuh.

## 3. Verifikasi Endpoint Operasional

- [ ] **Health Check (`GET /api/health`):** Mengembalikan HTTP `200` saat PostgreSQL terhubung dan `503` jika koneksi database gagal.
- [ ] **Cron Auto-Expire (`GET` & `POST /api/cron/expire-orders`):** Mengembalikan `401` tanpa header `Authorization: Bearer <CRON_SECRET>` atau `x-cron-secret`, dan mengembalikan `200` beserta `expiredCount` saat secret valid.

## 4. Perintah Uji Otomatis

### Unit & Integration Tests (Vitest)

```bash
npm run typecheck
npm run lint
npm run build
npm run test
```

### Playwright Tier 1 (UI/UX, Aksesibilitas & Antislop Gate, Tanpa Live DB)

Menjalankan produksi lokal (`next build` lalu `next start` otomatis oleh `playwright.config.ts`) di viewport mobile (`375x812`) dan desktop (`1440x900`):

```bash
npm run build
npm run test:e2e
```

Di Windows PowerShell apabila binary browser yang dipakai adalah Edge atau Chromium khusus, gunakan:

```powershell
npx.cmd playwright test
```

### Playwright Tier 2 (Full Live-DB UAT PRD Bagian 9A & 9B)

Set variabel lingkungan berikut terhadap database Supabase Staging yang sudah di-seed (`supabase/bootstrap_all.sql` / migrasi `001`–`010`), lalu jalankan suite lengkap:

Variabel wajib Tier 2:
- `E2E_LIVE_DB=1`
- `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `DATABASE_URL` (atau `E2E_BASE_URL` menuju URL staging aktif)
- `E2E_ADMIN_EMAIL` & `E2E_ADMIN_PASSWORD` (akun admin/owner terverifikasi)
- `E2E_MEMBER_EMAIL` & `E2E_MEMBER_PASSWORD` (akun member status `active` terverifikasi)
- Salah satu untuk uji signup BUG-03: `SUPABASE_SERVICE_ROLE_KEY` (auto-confirm & cleanup akun uji) atau `E2E_REGULAR_EMAIL` & `E2E_REGULAR_PASSWORD`

Contoh eksekusi di Linux/macOS:

```bash
E2E_LIVE_DB=1 \
E2E_ADMIN_EMAIL="admin@patawi.id" \
E2E_ADMIN_PASSWORD="password-admin" \
E2E_MEMBER_EMAIL="member@patawi.id" \
E2E_MEMBER_PASSWORD="password-member" \
SUPABASE_SERVICE_ROLE_KEY="service-role-key-staging" \
npx playwright test
```

Contoh eksekusi di Windows PowerShell:

```powershell
$env:E2E_LIVE_DB = "1"
$env:E2E_ADMIN_EMAIL = "admin@patawi.id"
$env:E2E_ADMIN_PASSWORD = "password-admin"
$env:E2E_MEMBER_EMAIL = "member@patawi.id"
$env:E2E_MEMBER_PASSWORD = "password-member"
$env:SUPABASE_SERVICE_ROLE_KEY = "service-role-key-staging"
npx.cmd playwright test
```
