# DESIGN.md: Patawi BrewSpace Design System & Direction

> **Canonical Direction:** Hangat, editorial roastery modern dengan nuansa krem parchment (`#F7F1E8`), espresso gelap (`#26160F`), aksen terakota panggang WCAG AA (`#9E4B14`), crema hangat (`#FDB882`), tipografi `Playfair Display` + `Plus Jakarta Sans` (`tabular-nums`), dan sudut konsentris terukur.

---

## 1. Liveliness Dials & Prinsip Anti-Slop

| Dial | Nilai | Alasan |
|---|---|---|
| **ENERGY** | `2` (Warm & Focused) | Krem hangat `#F7F1E8` dengan jangkar espresso `#26160F` dan aksen terakota `#9E4B14` terasa berkarakter roastery tanpa neon atau gradient berlebih. |
| **RHYTHM** | `2` (Balanced Editorial) | Storefront berganti ritme dari hero compact, rail pencarian penuh, baris kategori seimbang, grid produk terkurasi, hingga footer resmi Purwokerto Utara. |
| **MOTION** | `1` (Tactile & Crisp) | Transisi cepat 150-220ms tanpa `filter: blur`, tanpa marquee berjalan, tanpa `animate-pulse` dekoratif, dan menghormati `prefers-reduced-motion`. |

### Aturan Wajib (Locked)
1. **Satu sumber token:** Semua warna, radius, bayangan, dan fokus merujuk ke CSS variables di `src/app/globals.css`. Tidak menambah hex acak baru di komponen.
2. **Kontras WCAG AA (`>= 4.5:1` teks normal, `>= 3:1` teks besar/ikon):**
   - Untuk teks & tombol aksen putih pakai `--ptw-terracotta-700` (`#9E4B14`, **6.07:1** di putih, **5.43:1** di `#F7F1E8`).
   - Di atas `--ptw-crema` (`#FDB882`), teks wajib espresso gelap (`#26160F`, **10.2:1**).
   - Di atas anchor gelap (`#26160F`), teks sekunder aksen pakai `--ptw-gold-on-dark` (`#F6D2AF`, **12.2:1**).
3. **Tipografi minimum `12px` (`text-xs`):** Dilarang memakai `text-[9px]`, `text-[9.5px]`, `text-[10px]`, `text-[10.5px]`, atau `text-[11px]` untuk informasi/label yang dibaca user.
4. **Nominal & stok wajib `font-sans tabular-nums`:** `Playfair Display` hanya untuk heading editorial & nama produk.
5. **Kejujuran data:** Dilarang menampilkan rating bintang fiktif, jumlah petani/skor cupping tak bersumber, email fallback palsu, atau label `Live Map Preview` pada gambar statis.
6. **Zero slop ornament:** Dilarang `<Sparkles />`, marquee terpotong, `ptw-stage-blurred`, `filter: blur()` saat animasi modal masuk, dan `animate-pulse` pada elemen statis.
7. **Aksesibilitas & Mobile:**
   - Semua tap target minimal `44×44px` (`min-h-[44px] min-w-[44px]`).
   - Semua input wajib memiliki `<label htmlFor>` + `id` dan `:focus-visible` ring yang jelas.
   - Semua modal memakai `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, penutupan `Escape`, dan pemulihan fokus (`src/components/admin/dialog-utils.ts`).
   - Tanpa `select-none` pada modal, alamat, nomor order, atau invoice.
8. **Branding foto produk bersih:** Foto kemasan memakai rasio `aspect-square` (`1:1`) tanpa badge/tombol menutupi logo **PATAWI COFFEE ROASTERY** di bagian atas kemasan.

---

## 2. Token Warna & Radius (3-Layer Architecture)

```css
/* === LAYER 1: PRIMITIVES === */
:root {
  --ptw-espresso-950: #160C07;
  --ptw-espresso-900: #26160F;
  --ptw-espresso-800: #382015;
  --ptw-bark-700: #5C4D46;
  --ptw-bark-600: #695952;
  --ptw-cream-100: #F7F1E8;
  --ptw-cream-50: #FAF7F2;
  --ptw-ivory-0: #FFFFFF;
  --ptw-oat-200: #EDE4D8;
  --ptw-sand-200: #E3DAD0;
  --ptw-sand-300: #DDD0C0;
  --ptw-terracotta-700: #9E4B14;
  --ptw-terracotta-800: #823C0E;
  --ptw-copper-700: #865225;
  --ptw-crema-300: #FDB882;
  --ptw-gold-200: #F6D2AF;

  --ptw-forest-700: #1E6F50;
  --ptw-forest-100: #E6F4EE;
  --ptw-ochre-700: #9A4809;
  --ptw-ochre-100: #FEF3C7;
  --ptw-crimson-700: #B91C1C;
  --ptw-crimson-100: #FEE2E2;

  /* Concentric Radii (R_inner = R_outer - padding) */
  --ptw-radius-modal: 28px;
  --ptw-radius-modal-inner: 12px;
  --ptw-radius-card: 24px;
  --ptw-radius-card-inner: 12px;
  --ptw-radius-tile: 16px;
  --ptw-radius-tile-inner: 8px;
  --ptw-radius-pill: 9999px;
}
```

### Pasangan Teks Terlarang
- Jangan gunakan `#C86826` untuk teks di atas `#FFFFFF`, `#F7F1E8`, atau `#FAF7F2`.
- Jangan gunakan `#C86826` di atas `#FDB882`.
- Jangan gunakan `#865225` di atas `#26160F`.

---

## 3. Tipografi & Skala

- **Display / Heading:** `Playfair Display` (`600`, `700`) — judul hero, heading section, nama kopi.
- **UI / Body / Numerik:** `Plus Jakarta Sans` (`400`, `500`, `600`, `700`) dengan `tabular-nums` untuk harga Rupiah, gramatur, stok, dan nomor pesanan.
- **Minimum font size:** `12px` (`text-xs`). Body default `14px` (`text-sm`).

---

## 4. Arsitektur Komponen Storefront

- **Header (`BrewSpaceHeader`):** Sticky solid/translucent ringan, wordmark `Patawi BrewSpace`, 5 tab utama (`Beranda`, `Katalog`, `Keranjang`, `Pesanan`, `Profil`) dalam tray `overflow-hidden` dengan `aria-current="page"`, tautan akun mengarah ke tab `Profil`.
- **Bottom Nav Mobile (`BrewSpaceBottomNav`):** Pinned di viewport luar `.ptw-stage`, `overflow-hidden` agar sliding pill tidak meluber, `min-h-[44px]`, label `12px`.
- **Footer (`BrewSpaceFooter`):** Alamat resmi Purwokerto Utara, catatan *"Free sampling bisa datang ke toko kami"*, tautan WhatsApp `https://wa.me/6281327559999`, dan tautan `QR Menu Kedai` (`/menu`).
- **Kartu Produk (`ProductGridCard`):** Komponen tunggal untuk `HomeView` dan `CatalogView`. Menampilkan foto `1:1` bebas overlay logo, tombol favorit `44×44px`, badge roast & stok nyata (`Habis` / `Sisa X`), info kemasan tersedia, dan harga `tabular-nums` (+ coret Regular & harga Member bila login Member aktif).
- **Modal Storefront:** Solid surface, animasi `opacity`/`transform` cepat (tanpa `blur`), `useDialogFocusRestore` + `useDialogKeyTrap` (`Escape` + focus trap), `aria-modal="true"`.
