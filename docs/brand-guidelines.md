# Brand Guidelines v1.0: Patawi Coffee Roastery

## Quick Reference
- **Brand Name:** Patawi Coffee Roastery
- **Origin:** Purwokerto Utara, Banyumas, Jawa Tengah
- **Primary Color (Espresso):** `#3E2723`
- **Background Canvas (Cream):** `#F5EDE4`
- **Primary Accent (Caramel):** `#D99B52` (Text-safe dark variant on Cream: `#8C541A`)
- **Display Font:** `Playfair Display`
- **Body & UI Font:** `Inter` (with `tabular-nums` for prices and weights)
- **Voice:** Hangat, terpercaya, ahli sangrai lokal (artisanal yet operational)

---

## 1. Color Palette (WCAG 2.1 AA Verified)

### Core Palette (Max 3 Core + 1 Accent)
| Role | Name | Hex | RGB | Usage |
|---|---|---|---|---|
| Core 1 (Primary Ink & Anchor) | Espresso | `#3E2723` | `rgb(62, 39, 35)` | Primary text, dark hero/banner surface, high-contrast button text on Caramel |
| Core 2 (Canvas) | Warm Cream | `#F5EDE4` | `rgb(245, 237, 228)` | Primary page background across storefront and QR menu |
| Core 2b (Elevated Surface) | Ivory Paper | `#FFFDF9` | `rgb(255, 253, 249)` | Product cards, checkout summary, modal sheets, admin workspace |
| Core 3 (Secondary Ink) | Roasted Bark | `#5D4037` | `rgb(93, 64, 55)` | Secondary copy, tasting notes, metadata labels |
| Accent (Interactive Highlight) | Caramel | `#D99B52` | `rgb(217, 155, 82)` | Primary CTA background (with `#3E2723` text), active dark-surface highlights |
| Accent (Text-Safe on Light) | Roasted Amber | `#8C541A` | `rgb(140, 84, 26)` | Member pricing labels, inline links, active filter borders on Cream/Ivory |

### Neutral & Semantic Status Tokens
| Name | Hex | Usage | Contrast Verified |
|---|---|---|---|
| Border Subtle | `#E2D5C8` | Card borders, table dividers on Cream/Ivory | Structural divider |
| Surface Espresso Deep | `#1E1210` | Deep footer / member banner surface | `15.76:1` with Cream |
| Status Ready / Paid | `#1E6F50` | Stok tersedia, status Lunas / Member Aktif | `6.0:1` on `#FFFDF9` |
| Status Warning / Pending | `#B45309` | Stok menipis (<= 5), Menunggu Pembayaran / Approval | `4.94:1` on `#FFFDF9` |
| Status Danger / Closed | `#B91C1C` | Stok habis, Toko Tutup, Dibatalkan, form errors | `6.37:1` on `#FFFDF9` |

### Accessibility Guardrails
- Never place `#D99B52` text directly on `#F5EDE4` (`2.07:1` fails WCAG AA). Use `#8C541A` (`5.33:1`) for amber text on light surfaces.
- Never place `#FFFFFF` text on `#D99B52` (`2.4:1` fails WCAG AA). Always pair `#D99B52` fills with `#3E2723` Espresso ink (`5.77:1`).
- Primary body text `#3E2723` on `#F5EDE4` achieves `11.92:1` (exceeds WCAG AAA).

---

## 2. Typography

### Font Stack
```css
--font-display: 'Playfair Display', Georgia, serif;
--font-sans: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
```

### Type Scale (Mobile-First -> Desktop)
| Role | Font | Weight | Size (Mobile / Desktop) | Line Height | Tracking |
|---|---|---|---|---|---|
| Display Hero | Playfair Display | 700 | `32px / 44px` | `1.15` | `-0.02em` |
| Page Title (H1) | Playfair Display | 700 | `26px / 34px` | `1.2` | `-0.01em` |
| Section Title (H2) | Playfair Display | 600 | `20px / 24px` | `1.25` | `0` |
| Card Title (H3) | Inter | 600 | `16px / 18px` | `1.35` | `0` |
| Body | Inter | 400 | `15px / 16px` | `1.55` | `0` |
| Price & Qty | Inter (`tabular-nums`) | 600 | `15px / 16px` | `1.3` | `-0.01em` |
| Caption / Label | Inter | 500 | `12px / 13px` | `1.4` | `0.01em` |

---

## 3. Logo & Visual Assets (Placeholder Policy Until Client Finishing)

### Placeholder Standard (Beta Staging)
- **Wordmark Placeholder:** Typographic lockup `PATAWI` in `Playfair Display` 700 + subtitle `COFFEE ROASTERY` in `Inter` 500, paired with a clean geometric coffee-bean/roast-drum SVG mark (`#3E2723` / `#D99B52`).
- **Product Imagery:** Local assets in `/public/img/` (`fijne.png`, `mazzel.png`, `robusta.png`, `placeholder-bean.svg`). Missing product photos render a clean warm-tinted packaging placeholder with explicit label `[FOTO PRODUK]` and variant weight badge, never broken image icons or unapproved stock portraits.
- **No Unverified Claims:** Do not render fabricated customer counts, fake reviews, or unverified awards.

---

## 4. Voice & Tone (Bahasa Indonesia)

### Brand Personality
1. **Hangat & Membumi:** Dekat dengan penikmat kopi Banyumas dan pemilik kedai lokal.
2. **Presisi Sangrai:** Jelas soal profil roast (`Light`, `Medium`, `Dark`), gramasi (`200g`, `500g`, `1000g`), dan profil gilingan (`Biji Utuh`, `Giling Kasar`, `Giling Medium`, `Giling Halus`).
3. **Transparan:** Status stok, harga regular vs member B2B, estimasi ongkir, dan status pesanan disampaikan lugas tanpa jargon berlebihan.

### Tone by Context
| Context | Tone | Example Copy |
|---|---|---|
| Storefront Hero | Hangat & jelas | "Biji kopi sangrai segar dari Purwokerto Utara, siap seduh di rumah atau kedai Anda." |
| CTA Utama | Spesifik aksi | "Pilih Gilingan & Pesan", "Ajukan Harga Member B2B", "Bayar Pesanan Sekarang" |
| Toko Tutup | Sopan & informatif | "Roastery sedang tutup sementara (Sedang full roasting). Pesanan akan dibuka kembali segera." |
| Error / Stok Kurang | Lugas & solutif | "Stok varian ini tinggal 2 bungkus. Kurangi jumlah di keranjang untuk melanjutkan." |
| Prohibited Terms | Hindari buzzword & em dash | Jangan gunakan "AI Powered", "Revolusioner", "Seamless", "Next-Gen", atau karakter em dash (`—`). |

---

## 5. Iconography
- **Library:** `@phosphor-icons/react` (1.5px / regular stroke weight for navigation & UI controls; `fill` weight only for active tab / cart indicator).
- **No Emoji Icons:** Do not place literal emojis (such as coffee cup, rocket, checkmark, or fire emojis) in headings, buttons, badges, or navigation items. Use Phosphor SVG icons with `aria-hidden="true"` when paired with text.
