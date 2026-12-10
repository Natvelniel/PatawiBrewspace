# DESIGN.md: Patawi Coffee Roastery UI/UX Direction & System

> **Design Read:** Reading this as: Specialty coffee roastery storefront, table-side QR digital menu, B2B member portal, and operational admin console for Purwokerto retail buyers, café partners, and roastery staff, in a warm artisanal roastery editorial-utilitarian style, dial `ENERGY 2 / RHYTHM 2 / MOTION 1`.

---

## 1. Liveliness Dials & Design Intent

| Dial | Setting | Rationale |
|---|---|---|
| **ENERGY** | `2` (Balanced) | Warm `#F5EDE4` Cream canvas grounded by rich `#3E2723` Espresso anchor blocks and `#D99B52` Caramel primary CTAs. Inviting craft character without loud neon gradients or clutter. |
| **RHYTHM** | `2` (Consistent with breaks) | Storefront alternates compact store-status bar, editorial hero + featured origin highlight, sticky filter rail, and 2-column mobile/3-column desktop product grid. `/menu` switches to high-density scannable QR café list. `/admin` shifts to decision-first task workspaces. |
| **MOTION** | `1` (Subtle micro-interactions) | 150ms tactile press/hover transitions and clean bottom-sheet drawer entry (`prefers-reduced-motion` honored). Zero endless pulsing dots, floating hero loops, or stacked scroll animations. |

### Five Structural Levers
1. **One Focal Point per Screen:** Storefront leads to the catalog grid & grind picker; `/menu` leads to instant 1-tap ordering; `/checkout` leads to the single locked `Buat Pesanan` CTA; `/orders/[id]` leads to the payment countdown & status stepper; `/admin` leads to immediate operational actions (store toggle, pending orders, low stock).
2. **Hierarchical Contrast:** `Playfair Display` headlines paired with `Inter` tabular-numeric pricing (`Rp 85.000`) create immediate editorial-vs-transactional separation.
3. **Whitespace as Structure:** Generous vertical breathing room (`24px`–`40px`) between storefront sections; tight `8px`–`12px` functional density inside `/menu` rows and `/admin` tables.
4. **One Deliberate Accent:** `#D99B52` Caramel (with `#8C541A` text-safe dark amber) reserved strictly for primary purchase CTAs, active member pricing tags, and current navigation indicators.
5. **Identity Motif:** Tactile "Roast Tag" hairline dividers (`1px solid #E2D5C8`) and roast-profile badges (`Light`, `Medium`, `Dark`) with subtle warm-paper elevation, avoiding generic rounded SaaS bento cards.

### Written Reasons for Visual Decisions (Antislop R-31)
- **Color (`#3E2723` + `#F5EDE4` + `#D99B52`):** Directly preserves Patawi's roasted espresso, parchment cream, and caramel crema identity from `PRD.md`, tuned to pass WCAG AA contrast (`>= 4.5:1` for all text).
- **Theme (`Light Warm Cream Default`):** Daylight coffee shop & phone-in-hand QR scanning needs high legibility under bright café lighting; Espresso `#3E2723` dark surface blocks provide visual grounding for the hero and sticky cart bar. (Dark mode toggle can be added as an optional user preference if requested; both modes would be token-mapped via CSS variables.)
- **Typography (`Playfair Display` + `Inter`):** `Playfair Display` carries single-origin coffee craft warmth for titles (`Fijne`, `Mazzel`, `Robusta`), while `Inter` with `tabular-nums` guarantees crisp Indonesian Rupiah alignment and rapid scanning on 375px viewports.
- **Border Radius (`6px` inputs/badges, `10px` buttons/cards, `16px` mobile sheets):** Deliberate radius hierarchy distinguishes interactive controls from content containers instead of uniform pill shapes everywhere (R-11).
- **Elevation & Glass:** Solid `#FFFDF9` Ivory cards with `1px solid #E2D5C8` borders sit flat on `#F5EDE4`; subtle shadow (`0 8px 24px rgba(62, 39, 35, 0.12)`) is reserved only for floating cart bar, bottom sheets, and modals (R-12, zero decorative glow).

---

## 2. Three-Layer Design Token Architecture

```css
/* === LAYER 1: PRIMITIVES === */
:root {
  --ptw-espresso-950: #1E1210;
  --ptw-espresso-900: #3E2723;
  --ptw-bark-700: #5D4037;
  --ptw-bark-500: #8D6E63;
  --ptw-cream-100: #F5EDE4;
  --ptw-ivory-50: #FFFDF9;
  --ptw-sand-200: #E2D5C8;
  --ptw-caramel-400: #D99B52;
  --ptw-caramel-500: #C48236;
  --ptw-amber-700: #8C541A;
  --ptw-forest-700: #1E6F50;
  --ptw-forest-100: #E6F4EE;
  --ptw-ochre-700: #B45309;
  --ptw-ochre-100: #FEF3C7;
  --ptw-crimson-700: #B91C1C;
  --ptw-crimson-100: #FEE2E2;

  --ptw-radius-sm: 0.375rem;   /* 6px: badges, chips */
  --ptw-radius-md: 0.625rem;   /* 10px: buttons, inputs, cards */
  --ptw-radius-lg: 1rem;       /* 16px: bottom sheets, dialogs */

  --ptw-shadow-float: 0 8px 24px rgb(62 39 35 / 0.12);
  --ptw-duration-fast: 150ms;
}

/* === LAYER 2: SEMANTIC === */
:root {
  --color-bg-canvas: var(--ptw-cream-100);
  --color-bg-surface: var(--ptw-ivory-50);
  --color-bg-anchor: var(--ptw-espresso-900);
  --color-bg-anchor-deep: var(--ptw-espresso-950);

  --color-text-primary: var(--ptw-espresso-900);
  --color-text-secondary: var(--ptw-bark-700);
  --color-text-on-anchor: var(--ptw-cream-100);
  --color-text-accent: var(--ptw-amber-700);

  --color-accent: var(--ptw-caramel-400);
  --color-accent-hover: var(--ptw-caramel-500);
  --color-border: var(--ptw-sand-200);

  --color-success: var(--ptw-forest-700);
  --color-success-bg: var(--ptw-forest-100);
  --color-warning: var(--ptw-ochre-700);
  --color-warning-bg: var(--ptw-ochre-100);
  --color-danger: var(--ptw-crimson-700);
  --color-danger-bg: var(--ptw-crimson-100);
}

/* === LAYER 3: COMPONENT TOKENS === */
:root {
  --btn-primary-bg: var(--color-accent);
  --btn-primary-fg: var(--color-text-primary);
  --btn-primary-hover: var(--color-accent-hover);
  --btn-secondary-bg: var(--color-bg-anchor);
  --btn-secondary-fg: var(--color-text-on-anchor);
  --card-bg: var(--color-bg-surface);
  --card-border: var(--color-border);
  --focus-ring: 2px solid var(--ptw-amber-700);
}
```

---

## 3. Screen-by-Screen UI/UX Blueprint

### 3.1 Mobile-First Shell & Navigation Architecture
- **Public Header (56px sticky):** Brand wordmark `PATAWI` (`<Link href="/">`), quick store status pill (`Buka` / `Tutup` backed by real `store_settings.is_open`), Account link (`/account`), and Cart trigger with badge count.
- **Mobile Bottom Navigation (<= 767px, 64px height + safe-area inset):** 4 real destinations only (`Katalog /`, `QR Menu /menu`, `Pesanan /account#orders`, `Keranjang /cart`), all `>= 44px x 44px` tap targets.
- **Sticky Cart Summary Bar:** Appears above bottom nav when `cart.totalItems > 0` on `/` and `/menu`, displaying item count + dynamic total (Regular or active Member price) + `"Checkout"` action.
- **Global Accessibility Base CSS:**
  - `button, a[href], select, input[type="checkbox"], input[type="radio"], [role="button"] { cursor: pointer; }`
  - `button:disabled { cursor: not-allowed; opacity: 0.55; }`
  - `:focus-visible { outline: var(--focus-ring); outline-offset: 2px; }`

### 3.2 Storefront Catalog (`/`)
- **Top Status Strip (Conditional):** Renders immediately when `store_settings.is_open === false` in `--color-danger-bg` with `--color-danger` text showing `closed_message` (e.g., *"Sedang full roasting, buka kembali pukul 14.00"*), and disables checkout submission clearly.
- **Member Active Strip (Conditional):** Renders only when logged in and `member_status === 'active'`, showing *"Harga Member B2B Aktif"* on `--color-bg-anchor` so member savings are unmistakable.
- **Hero Section (Compact Mobile-First):** Espresso `#3E2723` anchor card with `Playfair Display` headline, single origin story line for Purwokerto Utara, and direct CTA `"Lihat Katalog Biji"` (`href="#katalog"`) + secondary link `"Buka QR Menu Kedai"` (`/menu`). Hero image (when present) uses `<Image priority />` / `fetchpriority="high"` with fixed `aspect-[16/10]` to prevent CLS.
- **Filter & Search Rail:** Instant keyword search input (`<label>` accessible) + horizontal scrollable chips for Category (`Semua`, `Arabica`, `Robusta`, `House Blend`) and Roast Level (`Semua`, `Light`, `Medium`, `Dark`).
- **Product Card Anatomy:**
  - `aspect-square` image container with fixed dimensions + clean stock badge (`Habis` / `Sisa X` only when `stock <= 5`).
  - Category + Roast label (`Inter` 12px), Product Name (`Playfair Display` 18px), concise tasting notes (`2` lines max).
  - Price display: starting Regular price (`tabular-nums`), plus strikethrough Regular + Member price in `--color-text-accent` ONLY if user is an approved Member (or compact *"Tersedia harga Member B2B"* info line).
  - CTA: `"Pilih Ukuran & Gilingan"` (`min-h-[44px]`).
- **Variant & Grind Selector Bottom Sheet (Mobile) / Modal (Desktop):**
  - Escapable with `Escape`, backdrop click, and close button (`aria-label="Tutup pilihan varian"`).
  - **Step A — Size Variant (`200g`, `500g`, `1000g`):** Shows exact price and remaining stock per size. Disables sizes with `stock === 0`.
  - **Step B — Grind Profile (`Biji Utuh`, `Giling Kasar`, `Giling Medium`, `Giling Halus`):** Radio card group. Explicitly displays how many units of the *same* variant are already in cart with *other* grinds (e.g., *"Di keranjang: 1x Biji Utuh (sisa stok tersedia: 4)"*) so `BUG-01` multi-grind behavior is transparent!
  - **Step C — Quantity + Add to Cart:** Clamped to `remainingStock = variant.stock - sumQtySameVariantAcrossAllGrindsInCart`.

### 3.3 QR Menu Digital (`/menu`)
- **Purpose:** Ultra-fast table-side scanning at Patawi café / roastery counter (`LCP`-focused, zero heavy hero, zero marketing fluff).
- **Layout:** Compact category jump tabs (`Arabica`, `Robusta`, `Blend`) + single-column dense menu rows on mobile (`<= 640px`), 2-column on tablet/desktop.
- **Row Anatomy:** Thumbnail (`64x64`, `aspect-square`), Name + Roast badge + Tasting notes, Regular price (+ Member price if approved), and 1-tap `+ Pesan` button opening the quick size/grind sheet. Out-of-stock items show `Habis` clearly with disabled button.

### 3.4 Cart & Checkout (`/cart` & `/checkout`)
- **Cart Line Key:** `cartItemKey = "${variantId}:${grindProfile}"` (supports identical product+size with 2+ grind profiles cleanly).
- **Live Stock Validation:** Each `+` button checks aggregate quantity across all grind profiles sharing `variantId` against `variant.stock`.
- **Checkout Form UX:**
  - Linked error summary alert (`role="alert"`, auto-focused on invalid submit) + inline `onBlur` field errors.
  - Fields with explicit `<label>`: Nama Lengkap, Nomor WhatsApp (auto-normalizes `08xx` / `+628xx` to `628xx`, validates 9-15 digits), Metode Pengiriman (`Self Pick-up`, `Kurir In-House Purwokerto`, `Ekspedisi`), Alamat Lengkap & Kode Area (disabled/hidden smoothly when `Self Pick-up` selected), Catatan Sangrai/Pesanan.
  - **Live Shipping Quote:** Calls `POST /api/shipping/quote` whenever `shipping_method` or `area_code` or cart weights change, showing loading state on the ongkir line without shifting layout height.
  - **Order Summary & Idempotency:** Shows Subtotal, Ongkir, Diskon/Harga Member badge, Grand Total (`tabular-nums`), optional Turnstile widget (when `TURNSTILE_ENABLED=true`), and single CTA `"Buat Pesanan"`.
  - **Double-Submit Protection:** Client generates `idempotencyKey = crypto.randomUUID()` per checkout session, disables button immediately on first tap (`aria-busy="true"`), and resets `idempotencyKey` only if cart contents change.

### 3.5 Order Receipt, Tracking & Payment Simulator (`/orders/[id]`)
- **Access:** Authenticated owner (`user_id`) OR guest URL token (`?token=...`) verified server-side via `token_hash`, plus fallback lookup form at `/orders/lookup`.
- **Linear Progress Stepper:** Visualizes the exact state machine:
  - Online payment flow: `Menunggu Pembayaran` -> `Baru` -> `Diproses` -> (`Siap Diambil` | `Dikirim`) -> `Selesai`
  - Terminal exception banners: `Dibatalkan` (shows `cancel_reason` + note *"Stok telah dikembalikan"*) or `Kedaluwarsa` (shows *"Batas waktu bayar habis, stok dikembalikan"* + button `"Pesan Ulang"`).
- **Payment Box (when `status === 'Menunggu Pembayaran'`):**
  - Live `expires_at` countdown timer (`MM:DD`, `tabular-nums`).
  - **Production / Midtrans mode:** Button `"Bayar Sekarang"` opening `payment_url`.
  - **Staging Simulator mode (`APP_ENV !== 'production' && PAYMENT_DRIVER === 'simulator'`):** Clearly bordered box labeled **`PANEL SIMULASI PEMBAYARAN (STAGING BETA)`** with 3 real action buttons triggering backend webhook/state endpoints:
    1. `Simulasi Bayar Berhasil (QRIS)` -> calls `POST /api/dev/simulate-payment` (`paid`)
    2. `Simulasi Kedaluwarsa` -> calls `POST /api/dev/simulate-payment` (`expired`)
    3. `Batalkan Pesanan` -> calls cancel endpoint -> restocks immediately

### 3.6 Customer & B2B Member Portal (`/account`)
- **Auth Flow:** Clean Tabs (`Masuk` / `Daftar`). Registration enforces email verification notice (`"Link verifikasi dikirim ke email Anda. Akun Member hanya aktif setelah email terverifikasi dan disetujui Admin."`).
- **Membership Status Card (No `BUG-03` Free-Member Confusion):**
  - `none`: Shows `"Status: Pelanggan Regular"` + expandable form `"Ajukan Akun Member B2B / Reseller"` (`business_name`, `phone_wa`).
  - `pending`: Shows `"Status: Menunggu Persetujuan Admin"` (prices remain Regular).
  - `active`: Shows `"Status: Member B2B Aktif"` + business name + approved date.
  - `suspended`: Shows `"Status: Keanggotaan Ditangguhkan"`.
- **Cross-Device Order History:** Paginated list fetched from `GET /api/me/orders` (using `user_id`), each row linking directly to `/orders/[id]`.

### 3.7 Operational Admin Console (`/admin/*`)
- **Anti-Slop Admin Shell:** No generic 4-equal-stat-cards + decorative donut chart + fake activity feed.
- **Navigation Shell:** Grouped sidebar on desktop (`Operasional`: Ringkasan, Pesanan; `Katalog`: Produk & Harga, Buku Besar Stok; `Pelanggan`: Pengajuan Member; `Staging` [only when `APP_ENV !== 'production'`]: Log Notifikasi Beta). Collapsible rail (`aria-expanded`) + accessible mobile drawer (`Escape` closes, returns focus). Active link uses both Caramel left indicator (`3px`) and surface fill.
- **`/admin` Overview (Decision-First):**
  1. **Immediate Store Control:** Big switch `"Status Toko: Buka / Tutup"` with inline `closed_message` input and `"Simpan Status"`.
  2. **Action Queues (Real DB Counts Only):**
     - Orders needing action (`Baru` + `Diproses` count -> link to `/admin/orders?status=Baru`).
     - Pending Member Approvals (`member_status = 'pending'` count -> link to `/admin/members`).
     - Low Stock Variants (`stock <= 5` list with direct `+ Stok` quick modal).
  3. **Today's Real Summary:** Order count today & Paid revenue today (`Rp 0` if zero, labeled `"Hari ini"`).
- **`/admin/orders`:**
  - Search (`PTW-...`, customer name, WA), status filter tabs, date range filter, cursor pagination (`Muat Lebih Banyak` / Prev-Next).
  - Each order shows `MEMBER` or `REGULAR` pricing badge + `PAID`/`UNPAID` badge + allowed state transitions ONLY (disabled/hidden invalid jumps like `Selesai -> Baru`).
  - Transition to `Dikirim` opens modal requiring `courier_name` & `tracking_number`.
  - Transition to `Dibatalkan` opens modal requiring `cancel_reason` + explicit confirmation *"Stok akan otomatis dikembalikan ke inventaris"*.
- **`/admin/products`:**
  - Create/Edit Product & Variants drawer **without any editable `stock` field** (preventing `BUG-04` lost updates). Optimistic lock `version` hidden field surfaces conflict toast if edited concurrently.
  - Separate `"Adjust Stok (+/-)"` button per variant row -> opens Delta Stock Modal (`delta` integer, required `reason` dropdown, `note`).
  - Soft-delete button (`"Arsipkan Produk"`) with confirmation dialog noting historical orders stay intact.
- **`/admin/stock-logs`:** Paginated ledger showing timestamp, SKU/variant, delta (`+10` / `-2`), `balance_after`, `reason`, `actor_email`, and linked `order_id`.
- **`/admin/members`:** Filterable queue (`pending`, `active`, `suspended`) with `"Setujui Member"` and `"Tangguhkan"` actions.
- **`/admin/beta-logs`:** Visible only when `APP_ENV !== 'production'`, listing `notification_logs` (`mock_preview`) with full Indonesian WA message body preview and recipient WA number.

---

## 4. UI States & Antislop Delivery Checklist (Mandatory During Implementation)
Every data-driven screen (`/`, `/menu`, `/checkout`, `/orders/[id]`, `/account`, `/admin/*`) must ship:
1. **Loading state:** Layout-matched skeleton preserving `aspect-ratio` and row heights (no CLS jump).
2. **Empty state:** Explains *why* it is empty + single concrete next action (e.g., *"Belum ada pesanan berstatus Diproses. Cek tab Baru untuk mulai sangrai."*).
3. **Error state:** Clear Indonesian error message + `"Coba Lagi"` retry button.
4. **R-02 / R-15 / R-16 / R-25 / R-32 / R-39 / R-40 Check:** Zero em dashes (`—`), zero AI buzzwords, zero dead buttons, full keyboard `Tab`/`Enter`/`Escape` flow, and verified contrast ratios.
