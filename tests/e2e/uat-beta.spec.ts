import { expect, test, type Locator, type Page } from '@playwright/test';
import type { CatalogResponse, ShippingQuoteResult } from '../../src/lib/types/domain';

/**
 * Two-Tier E2E Suite for Patawi Coffee Roastery Beta:
 *
 * Tier 1 (Always-run against real `next start`):
 *   - Visits `/`, `/menu`, `/cart`, `/checkout`, `/orders/lookup`, `/account`, `/admin`
 *     at mobile (`375x812`) and desktop (`1440x900`).
 *   - Verifies HTTP 200, `<html lang="id">`, unique `<title>`, semantic landmarks,
 *     single `<h1>` without skipped heading levels, zoomable viewport meta,
 *     zero horizontal overflow, `>= 44px` interactive tap targets, zero em dashes,
 *     valid image dimensions/naturalWidth, cursor affordances, keyboard `Tab`/`Escape`
 *     focus behavior, and zero uncaught `pageerror`/`console.error`.
 *
 * Tier 2 (`E2E_LIVE_DB === '1'` — Full PRD Section 9 UAT Checklist A & B):
 *   Required environment variables when `E2E_LIVE_DB=1`:
 *     - `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
 *       (or `E2E_BASE_URL` pointing to a live staging deployment)
 *     - `E2E_ADMIN_EMAIL` & `E2E_ADMIN_PASSWORD` (confirmed admin/owner user)
 *     - `E2E_MEMBER_EMAIL` & `E2E_MEMBER_PASSWORD` (confirmed active Member B2B user)
 *     - Optional for BUG-03 fresh signup confirmation:
 *       `SUPABASE_SERVICE_ROLE_KEY` (auto-confirms newly registered user & cleans up)
 *       OR `E2E_REGULAR_EMAIL` & `E2E_REGULAR_PASSWORD` (confirmed non-member user)
 */

const LIVE_DB_ENABLED = process.env.E2E_LIVE_DB === '1';

const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 812 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

const AUDIT_ROUTES = [
  { path: '/', isPublic: true },
  { path: '/menu', isPublic: true },
  { path: '/cart', isPublic: true },
  { path: '/checkout', isPublic: true },
  { path: '/orders/lookup', isPublic: true },
  { path: '/account', isPublic: true },
  { path: '/admin', isPublic: false },
] as const;

const FORBIDDEN_BUZZWORDS = [
  'ai powered',
  'next generation',
  'revolutionary',
  'seamless',
  'cutting edge',
];

const FORBIDDEN_GENERIC_CTAS = new Set([
  'get started',
  'learn more',
  'try now',
  'explore',
  'discover',
]);

const MOCK_CATALOG: CatalogResponse = {
  categories: [
    {
      id: 'arabica',
      name: 'Arabica',
      defaultImageUrl: '/img/fijne.svg',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: 'robusta',
      name: 'Robusta',
      defaultImageUrl: '/img/robusta.svg',
      sortOrder: 2,
      isActive: true,
    },
    {
      id: 'blend',
      name: 'House Blend',
      defaultImageUrl: '/img/mazzel.svg',
      sortOrder: 3,
      isActive: true,
    },
  ],
  roastLevels: [
    {
      id: 'light',
      name: 'Light',
      defaultImageUrl: '/img/placeholder-bean.svg',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: 'medium',
      name: 'Medium',
      defaultImageUrl: '/img/placeholder-bean.svg',
      sortOrder: 2,
      isActive: true,
    },
    {
      id: 'dark',
      name: 'Dark',
      defaultImageUrl: '/img/placeholder-bean.svg',
      sortOrder: 3,
      isActive: true,
    },
  ],
  products: [
    {
      id: 'fijne-arabica',
      categoryId: 'arabica',
      roastId: 'medium',
      name: 'Fijne Arabica',
      description:
        'Single origin Jawa Tengah sangrai medium untuk filter dan espresso harian.',
      tastingNotes: 'Karamel manis, aprikot, cokelat susu, aftertaste bersih',
      imageUrl: '/img/fijne.svg',
      isActive: true,
      version: 1,
      variants: [
        {
          id: '11111111-1111-4111-8111-000000000001',
          productId: 'fijne-arabica',
          sku: 'PTW-FIJ-200',
          sizeGrams: 200,
          weightGrams: 240,
          priceRegular: 85000,
          priceMember: 72000,
          stock: 20,
          isActive: true,
          version: 1,
        },
        {
          id: '11111111-1111-4111-8111-000000000002',
          productId: 'fijne-arabica',
          sku: 'PTW-FIJ-500',
          sizeGrams: 500,
          weightGrams: 560,
          priceRegular: 195000,
          priceMember: 165000,
          stock: 14,
          isActive: true,
          version: 1,
        },
      ],
    },
    {
      id: 'mazzel-blend',
      categoryId: 'blend',
      roastId: 'dark',
      name: 'Mazzel Blend',
      description: 'House blend andalan Patawi untuk espresso susu dan tubruk.',
      tastingNotes: 'Cokelat hitam, gula aren, kacang panggang, body tebal',
      imageUrl: '/img/mazzel.svg',
      isActive: true,
      version: 1,
      variants: [
        {
          id: '11111111-1111-4111-8111-000000000004',
          productId: 'mazzel-blend',
          sku: 'PTW-MAZ-200',
          sizeGrams: 200,
          weightGrams: 240,
          priceRegular: 78000,
          priceMember: 66000,
          stock: 3,
          isActive: true,
          version: 1,
        },
      ],
    },
    {
      id: 'robusta-banyumas',
      categoryId: 'robusta',
      roastId: 'dark',
      name: 'Robusta Banyumas',
      description: 'Fine robusta petik merah dari lereng Slamet Banyumas.',
      tastingNotes: 'Kakao pahit, rempah hangat, aroma nutty, crema tebal',
      imageUrl: '/img/robusta.svg',
      isActive: true,
      version: 1,
      variants: [
        {
          id: '11111111-1111-4111-8111-000000000007',
          productId: 'robusta-banyumas',
          sku: 'PTW-ROB-200',
          sizeGrams: 200,
          weightGrams: 240,
          priceRegular: 65000,
          priceMember: 55000,
          stock: 0,
          isActive: true,
          version: 1,
        },
      ],
    },
  ],
  storeStatus: {
    is_open: true,
    closed_message: 'Roastery sedang tutup sementara.',
  },
  paymentConfig: {
    allow_cod_pickup: true,
    payment_expiry_minutes: 30,
  },
  isMemberActive: false,
};

function attachRuntimeErrorListeners(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const httpErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('response', (res) => {
    if (res.status() >= 400) {
      httpErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return { pageErrors, consoleErrors, httpErrors };
}

async function assertDomAndAntislopInvariants(
  page: Page,
  options: { isPublic: boolean; viewportWidth: number; route: string },
) {
  const { isPublic, viewportWidth, route } = options;

  // 1. Document language & unique non-empty title
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  const title = await page.title();
  expect(title.trim().length, `Expected non-empty title on ${route}`).toBeGreaterThan(0);

  // 2. Viewport meta must not disable user zoom (R-39)
  const viewportContent = await page
    .locator('meta[name="viewport"]')
    .getAttribute('content');
  expect(viewportContent, `Missing viewport meta on ${route}`).toBeTruthy();
  expect(viewportContent).not.toMatch(/user-scalable\s*=\s*no/i);
  expect(viewportContent).not.toMatch(/maximum-scale\s*=\s*1(\.0+)?(\b|,|$)/i);

  // 3. Semantic landmarks (R-39)
  await expect(page.locator('main')).toBeVisible();
  if (isPublic) {
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();
    const visibleNavCount = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('nav')).filter((nav) => {
        const style = window.getComputedStyle(nav);
        const rect = nav.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.height > 0;
      }).length;
    });
    expect(
      visibleNavCount,
      `Expected at least 1 visible <nav> on ${route} (${viewportWidth}px)`,
    ).toBeGreaterThan(0);
  }

  // 4. Single <h1> and non-skipped heading hierarchy (R-39)
  const h1Count = await page.locator('h1').count();
  expect(h1Count, `Expected exactly 1 <h1> on ${route}`).toBe(1);
  await expect(page.locator('h1')).toBeVisible();

  const headings = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6')).map(
      (el) => ({
        level: Number(el.tagName.slice(1)),
        text: (el.textContent ?? '').trim(),
      }),
    );
  });
  expect(headings.length).toBeGreaterThan(0);
  expect(headings[0].level, `First heading on ${route} must be h1`).toBe(1);
  for (let i = 1; i < headings.length; i++) {
    expect(
      headings[i].level,
      `Skipped heading level on ${route}: h${headings[i - 1].level} -> h${headings[i].level} (${headings[i].text})`,
    ).toBeLessThanOrEqual(headings[i - 1].level + 1);
  }

  // 5. Zero horizontal overflow (R-03)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    overflow.scrollWidth,
    `Horizontal overflow on ${route} at ${viewportWidth}px: scrollWidth=${overflow.scrollWidth} > innerWidth=${overflow.innerWidth}`,
  ).toBeLessThanOrEqual(overflow.innerWidth);

  // 6. Zero em dashes and zero AI marketing buzzwords in rendered text (R-02, R-16)
  const bodyText = await page.evaluate(() => document.body.innerText);
  expect(
    bodyText.includes('\u2014'),
    `Found forbidden em dash on ${route}`,
  ).toBe(false);
  const lowerBody = bodyText.toLowerCase();
  for (const buzz of FORBIDDEN_BUZZWORDS) {
    expect(
      lowerBody.includes(buzz),
      `Found forbidden buzzword "${buzz}" on ${route}`,
    ).toBe(false);
  }

  // 7. Images: intrinsic dimensions + loaded + alt attribute (R-39, R-40)
  const images = page.locator('img:visible');
  const imgCount = await images.count();
  for (let i = 0; i < imgCount; i++) {
    const img = images.nth(i);
    await img.scrollIntoViewIfNeeded();
    const imgInfo = await img.evaluate((el: HTMLImageElement) => ({
      src: el.getAttribute('src') ?? '',
      alt: el.getAttribute('alt'),
      complete: el.complete,
      naturalWidth: el.naturalWidth,
      widthAttr: el.getAttribute('width'),
      heightAttr: el.getAttribute('height'),
      aspectRatio: window.getComputedStyle(el).aspectRatio,
    }));
    expect(imgInfo.alt, `Missing alt attribute on ${imgInfo.src}`).not.toBeNull();
    expect(imgInfo.complete, `Image not complete: ${imgInfo.src}`).toBe(true);
    expect(imgInfo.naturalWidth, `Broken image: ${imgInfo.src}`).toBeGreaterThan(0);
    expect(
      Boolean(imgInfo.widthAttr && imgInfo.heightAttr) ||
        imgInfo.aspectRatio !== 'auto',
      `Image missing dimensions or aspect-ratio: ${imgInfo.src}`,
    ).toBe(true);
  }

  // 8. Interactive controls: tap targets >= 44px on mobile, cursor pointer, no generic CTAs (R-03, R-15, R-39)
  const controls = await page.evaluate(() => {
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>('button, a[href]'),
    );
    return nodes
      .map((el) => {
        const style = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        const isSrOnly =
          el.classList.contains('sr-only') &&
          rect.width <= 2 &&
          rect.height <= 2;
        const isInlineProseLink =
          el.tagName === 'A' &&
          style.display === 'inline' &&
          Boolean(el.closest('p, div.border-t'));

        return {
          tag: el.tagName,
          text: (el.textContent ?? '').trim(),
          ariaLabel: el.getAttribute('aria-label') ?? '',
          href: el.getAttribute('href') ?? '',
          disabled: el.hasAttribute('disabled'),
          visible:
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            rect.width > 0 &&
            rect.height > 0 &&
            !isSrOnly,
          width: rect.width,
          height: rect.height,
          cursor: style.cursor,
          isInlineProseLink,
        };
      })
      .filter((item) => item.visible);
  });

  for (const ctrl of controls) {
    const labelLower = (ctrl.text || ctrl.ariaLabel).toLowerCase();
    expect(
      FORBIDDEN_GENERIC_CTAS.has(labelLower),
      `Generic AI CTA "${ctrl.text}" found on ${route}`,
    ).toBe(false);

    if (!ctrl.disabled) {
      expect(
        ctrl.cursor,
        `Interactive control "${ctrl.text || ctrl.ariaLabel}" missing cursor:pointer on ${route}`,
      ).toBe('pointer');
    }

    if (viewportWidth <= 420 && !ctrl.isInlineProseLink) {
      expect(
        ctrl.height,
        `Tap target height < 44px on mobile (${route}): ${ctrl.tag} "${ctrl.text || ctrl.ariaLabel}" (${ctrl.width}x${ctrl.height})`,
      ).toBeGreaterThanOrEqual(44);
      if (ctrl.text.length === 0) {
        expect(
          ctrl.width,
          `Icon-only tap target width < 44px on mobile (${route}): ${ctrl.tag} "${ctrl.ariaLabel}" (${ctrl.width}x${ctrl.height})`,
        ).toBeGreaterThanOrEqual(44);
      }
    }
  }

  return title;
}

test.describe('Tier 1: Always-Run UI/UX, Accessibility & Antislop Delivery Gate', () => {
  test('all routes pass semantics, layout, tap-target, image, em-dash, and zero-console-error checks at mobile & desktop', async ({
    page,
  }) => {
    const { pageErrors, consoleErrors, httpErrors } =
      attachRuntimeErrorListeners(page);
    const titlesByViewport = new Map<string, Set<string>>();

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const titleSet = new Set<string>();
      titlesByViewport.set(vp.name, titleSet);

      for (const routeInfo of AUDIT_ROUTES) {
        pageErrors.length = 0;
        consoleErrors.length = 0;
        httpErrors.length = 0;

        const response = await page.goto(routeInfo.path, {
          waitUntil: 'load',
        });
        expect(
          response?.status(),
          `Expected HTTP 200 for ${routeInfo.path}`,
        ).toBe(200);
        await expect(page.locator('h1')).toBeVisible();

        const pageTitle = await assertDomAndAntislopInvariants(page, {
          isPublic: routeInfo.isPublic,
          viewportWidth: vp.width,
          route: routeInfo.path,
        });
        titleSet.add(pageTitle);

        if (routeInfo.path === '/') {
          const heroImg = page.locator('img[fetchpriority="high"]');
          await expect(heroImg).toHaveCount(1);
          await expect(heroImg).not.toHaveAttribute('loading', 'lazy');
        }

        expect(
          pageErrors,
          `Uncaught pageerror on ${routeInfo.path} (${vp.name})`,
        ).toEqual([]);
        expect(
          consoleErrors,
          `Console error on ${routeInfo.path} (${vp.name}); HTTP >=400 responses: ${httpErrors.join(', ')}`,
        ).toEqual([]);
      }

      expect(
        titleSet.size,
        `Expected unique <title> across all ${AUDIT_ROUTES.length} routes at ${vp.name}`,
      ).toBe(AUDIT_ROUTES.length);
    }
  });

  test('keyboard Tab navigation shows visible focus indicators and interactive routes respond cleanly', async ({
    page,
  }) => {
    const { pageErrors, consoleErrors, httpErrors } =
      attachRuntimeErrorListeners(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Storefront keyboard Tab traversal + visible focus indicator (R-32)
    await page.goto('/', { waitUntil: 'load' });
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', {
      name: 'Langsung ke konten utama',
    });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeVisible();
    const skipOutline = await skipLink.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
    });
    expect(skipOutline.outlineStyle).not.toBe('none');
    expect(Number.parseFloat(skipOutline.outlineWidth)).toBeGreaterThanOrEqual(1);

    await page.keyboard.press('Tab');
    const brandLink = page.locator('header a[href="/"]').first();
    await expect(brandLink).toBeFocused();

    // 2. Cart empty-state CTAs navigate to / and /menu (R-26, R-27, R-35)
    await page.goto('/cart', { waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: 'Keranjang belanja masih kosong' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Jelajahi Katalog' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/cart', { waitUntil: 'load' });
    await expect(
      page.getByRole('link', { name: 'Buka QR Menu Kedai' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Buka QR Menu Kedai' }).click();
    await expect(page).toHaveURL(/\/menu$/);

    // 3. Order lookup validation feedback (R-26, R-35)
    await page.goto('/orders/lookup', { waitUntil: 'load' });
    await page.getByRole('button', { name: 'Cek Status Pesanan' }).click();
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'ID pesanan minimal 3 karakter.' }),
    ).toBeVisible();
    await page.getByLabel('ID Pesanan').fill('PTW-20261213-ABC123');
    await page.getByLabel('Token Akses Pesanan').fill('123');
    await page.getByRole('button', { name: 'Cek Status Pesanan' }).click();
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'Token akses pesanan minimal 6 karakter.' }),
    ).toBeVisible();

    // 4. Account tabs keyboard ArrowRight/ArrowLeft, password visibility toggle, and form validation
    await page.goto('/account', { waitUntil: 'load' });
    const loginTab = page.getByRole('tab', { name: 'Masuk' });
    const registerTab = page.getByRole('tab', { name: 'Daftar' });
    await expect(loginTab).toHaveAttribute('aria-selected', 'true');

    await loginTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(registerTab).toBeFocused();
    await expect(registerTab).toHaveAttribute('aria-selected', 'true');
    await expect(
      page.getByText(/Link verifikasi dikirim ke email Anda/),
    ).toBeVisible();

    await page.keyboard.press('ArrowLeft');
    await expect(loginTab).toBeFocused();
    await expect(loginTab).toHaveAttribute('aria-selected', 'true');

    const togglePasswordBtn = page.getByRole('button', {
      name: 'Tampilkan kata sandi',
    });
    await togglePasswordBtn.click();
    await expect(
      page.getByRole('button', { name: 'Sembunyikan kata sandi' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#login-password')).toHaveAttribute(
      'type',
      'text',
    );

    await page.getByRole('button', { name: 'Masuk ke Akun' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Alamat email wajib diisi.' }),
    ).toBeVisible();

    await registerTab.click();
    await page.getByRole('button', { name: 'Daftar Akun Baru' }).click();
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'Nama lengkap minimal 2 karakter.' }),
    ).toBeVisible();

    // 5. Admin unauthenticated gate links
    await page.goto('/admin', { waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: 'Masuk sebagai Admin Diperlukan' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Halaman Akun' }).click();
    await expect(page).toHaveURL(/\/account$/);

    await page.goto('/admin', { waitUntil: 'load' });
    await expect(
      page.getByRole('link', { name: 'Kembali ke Toko' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Kembali ke Toko' }).click();
    await expect(page).toHaveURL(/\/$/);

    expect(pageErrors).toEqual([]);
    expect(
      consoleErrors,
      `Console errors occurred; HTTP >=400 responses: ${httpErrors.join(', ')}`,
    ).toEqual([]);
  });

  test('catalog sheet keyboard Tab trap & Escape focus restore, multi-grind cart, and responsive cart/checkout UI', async ({
    page,
  }) => {
    test.skip(
      LIVE_DB_ENABLED,
      'Uses offline /api/catalog mock to exercise loaded storefront & sheet states; Tier 2 tests live DB catalog directly.',
    );
    const { pageErrors, consoleErrors, httpErrors } =
      attachRuntimeErrorListeners(page);

    await page.route('**/api/catalog', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_CATALOG),
      });
    });

    await page.route('**/api/shipping/quote', async (route) => {
      const body = route.request().postDataJSON() as {
        shippingMethod?: string;
      };
      const method =
        body?.shippingMethod === 'in_house'
          ? 'in_house'
          : body?.shippingMethod === 'expedition'
            ? 'expedition'
            : 'self_pickup';
      const quote: ShippingQuoteResult = {
        shippingMethod: method,
        label:
          method === 'in_house'
            ? 'Kurir In-House Purwokerto'
            : method === 'expedition'
              ? 'Ekspedisi'
              : 'Self Pick-up di Roastery',
        shippingCost: method === 'in_house' ? 10000 : method === 'expedition' ? 12000 : 0,
        totalWeightGrams: 480,
        billableKg: 1,
        estimatedNote:
          method === 'self_pickup' ? 'Ambil langsung di roastery' : undefined,
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(quote),
      });
    });

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/', { waitUntil: 'load' });

    // Trigger client catalog load via Retry button (recovers from no-DB SSR error state)
    const retryBtn = page.getByRole('button', { name: 'Coba Lagi' });
    if (await retryBtn.isVisible()) {
      await retryBtn.click();
    }

    await expect(page.getByText('Fijne Arabica')).toBeVisible();
    await expect(page.getByText('Stok Habis')).toBeVisible();

    // Test search & clear button + filter reset
    const searchInput = page.getByLabel('Cari biji kopi atau catatan rasa');
    await searchInput.fill('Fijne');
    await expect(page.getByText('Menampilkan 1 dari 3 produk')).toBeVisible();
    const clearSearchBtn = page.getByRole('button', { name: 'Hapus pencarian' });
    await expect(clearSearchBtn).toBeVisible();
    const clearBox = await clearSearchBtn.boundingBox();
    expect(clearBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(clearBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    await clearSearchBtn.click();
    await expect(page.getByText('Menampilkan 3 dari 3 produk')).toBeVisible();

    // Verify loaded storefront passes mobile Antislop checks
    await assertDomAndAntislopInvariants(page, {
      isPublic: true,
      viewportWidth: 375,
      route: '/ (loaded catalog)',
    });

    // Open VariantGrindSheet, verify keyboard Tab trap and Escape focus return
    const selectFijneBtn = page
      .locator('article', { hasText: 'Fijne Arabica' })
      .getByRole('button', { name: 'Pilih Ukuran & Gilingan' });
    await selectFijneBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const closeDialogBtn = dialog.getByRole('button', {
      name: 'Tutup pilihan varian',
    });
    await expect(closeDialogBtn).toBeFocused();

    // Shift+Tab from first focusable wraps to last focusable inside dialog
    await page.keyboard.press('Shift+Tab');
    const focusedInsideDialog = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return Boolean(dlg && dlg.contains(document.activeElement));
    });
    expect(focusedInsideDialog).toBe(true);

    // Escape closes dialog and restores focus to trigger button
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(selectFijneBtn).toBeFocused();

    // Add Fijne Arabica 200g Biji Utuh + Giling Halus into cart
    await selectFijneBtn.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('radio', { name: /200g/ }).click();
    await dialog.getByRole('radio', { name: /Biji Utuh/ }).click();
    await dialog.getByRole('button', { name: /Tambah ke Keranjang/ }).click();
    await expect(dialog).toBeHidden();

    await selectFijneBtn.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Di keranjang: 1x Biji Utuh/)).toBeVisible();
    await dialog.getByRole('radio', { name: /Giling Halus/ }).click();
    await dialog.getByRole('button', { name: /Tambah ke Keranjang/ }).click();

    // Sticky cart bar shows 2 item
    const stickyCart = page.getByLabel('Ringkasan keranjang belanja');
    await expect(stickyCart).toContainText('2 item');

    // Navigate to /cart and check both mobile and desktop layouts
    await page.goto('/cart', { waitUntil: 'load' });
    await expect(page.locator('[data-cart-key]')).toHaveCount(2);
    await expect(page.getByText('Biji Utuh')).toBeVisible();
    await expect(page.getByText('Giling Halus')).toBeVisible();
    await assertDomAndAntislopInvariants(page, {
      isPublic: true,
      viewportWidth: 375,
      route: '/cart (populated)',
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await assertDomAndAntislopInvariants(page, {
      isPublic: true,
      viewportWidth: 1440,
      route: '/cart (populated)',
    });

    // Navigate to /checkout and verify responsive layout + shipping toggle
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/checkout', { waitUntil: 'load' });
    await expect(page.getByLabel(/Nama Lengkap/)).toBeVisible();
    await page.getByLabel(/Kurir In-House Purwokerto/).check();
    await expect(page.getByLabel(/Alamat Pengiriman Lengkap/)).toBeVisible();
    await assertDomAndAntislopInvariants(page, {
      isPublic: true,
      viewportWidth: 375,
      route: '/checkout (populated)',
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await assertDomAndAntislopInvariants(page, {
      isPublic: true,
      viewportWidth: 1440,
      route: '/checkout (populated)',
    });

    // Verify loaded QR Menu (/menu) with out-of-stock indicator and category jump nav
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/menu', { waitUntil: 'load' });
    const menuRetryBtn = page.getByRole('button', { name: 'Coba Lagi' });
    if (await menuRetryBtn.isVisible()) {
      await menuRetryBtn.click();
    }
    await expect(page.getByText('Fijne Arabica')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Robusta Banyumas stok habis' }),
    ).toBeDisabled();
    await expect(
      page.getByRole('navigation', { name: 'Lompat ke kategori menu' }),
    ).toBeVisible();
    await assertDomAndAntislopInvariants(page, {
      isPublic: true,
      viewportWidth: 375,
      route: '/menu (loaded)',
    });

    // Mobile bottom navigation links reach real destinations (R-24, R-26, R-35)
    const bottomNav = page.getByRole('navigation', {
      name: 'Navigasi bawah ponsel',
    });
    await bottomNav.getByRole('link', { name: 'Keranjang' }).click();
    await expect(page).toHaveURL(/\/cart$/);
    await bottomNav.getByRole('link', { name: 'Pesanan' }).click();
    await expect(page).toHaveURL(/\/account#orders$/);
    await bottomNav.getByRole('link', { name: 'Katalog' }).click();
    await expect(page).toHaveURL(/\/$/);

    expect(pageErrors).toEqual([]);
    expect(
      consoleErrors,
      `Console errors occurred; HTTP >=400 responses: ${httpErrors.join(', ')}`,
    ).toEqual([]);
  });
});

// =============================================================================
// Tier 2: Full PRD Section 9 Live-DB UAT Suite (gated on E2E_LIVE_DB === '1')
// =============================================================================

function requireLiveEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing required live E2E env var ${name} (set when E2E_LIVE_DB=1).`,
    );
  }
  return value;
}

async function signInViaAccountPage(
  page: Page,
  email: string,
  password: string,
) {
  await page.goto('/account', { waitUntil: 'networkidle' });
  const signOutBtn = page.getByRole('button', { name: 'Keluar' });
  if (await signOutBtn.isVisible().catch(() => false)) {
    await signOutBtn.click();
    await expect(page.getByRole('tab', { name: 'Masuk' })).toBeVisible();
  }

  await page.getByRole('tab', { name: 'Masuk' }).click();
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: 'Masuk ke Akun' }).click();
  await expect(page.getByRole('button', { name: 'Keluar' })).toBeVisible({
    timeout: 15_000,
  });
}

async function addProductVariantToCart(
  page: Page,
  options: {
    productName: string;
    sizeLabel: string;
    grindProfile: 'Biji Utuh' | 'Giling Kasar' | 'Giling Medium' | 'Giling Halus';
    qty?: number;
  },
) {
  await page.goto('/', { waitUntil: 'networkidle' });
  const card = page.locator('article', { hasText: options.productName }).first();
  await card.getByRole('button', { name: 'Pilih Ukuran & Gilingan' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('radio', { name: new RegExp(options.sizeLabel) }).click();
  await dialog
    .getByRole('radio', { name: new RegExp(options.grindProfile) })
    .click();

  const targetQty = options.qty ?? 1;
  for (let i = 1; i < targetQty; i++) {
    await dialog.getByRole('button', { name: 'Tambah jumlah' }).click();
  }

  await dialog.getByRole('button', { name: /Tambah ke Keranjang/ }).click();
  await expect(dialog).toBeHidden();
}

async function readVariantStockFromDialog(
  page: Page,
  productName: string,
  sizeLabel: string,
): Promise<number> {
  await page.goto('/', { waitUntil: 'networkidle' });
  const card = page.locator('article', { hasText: productName }).first();
  await card.getByRole('button', { name: 'Pilih Ukuran & Gilingan' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const sizeRadio = dialog.getByRole('radio', {
    name: new RegExp(sizeLabel),
  });
  const text = (await sizeRadio.innerText()).trim();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  if (/Habis/i.test(text)) return 0;
  const match = text.match(/(?:Stok|Sisa)\s+(\d+)/i);
  if (!match) {
    throw new Error(`Unable to parse stock from variant radio text: "${text}"`);
  }
  return Number(match[1]);
}

async function submitSelfPickupOnlineOrder(
  page: Page,
  customerName: string,
  customerWa = '081234567890',
): Promise<{ orderId: string; orderUrl: string; token: string | null }> {
  await page.goto('/checkout', { waitUntil: 'networkidle' });
  await page.getByLabel(/Nama Lengkap/).fill(customerName);
  await page.getByLabel(/Nomor WhatsApp/).fill(customerWa);
  await page.getByLabel(/Self Pick-up/).check();
  await page.getByLabel(/Pembayaran Online/).check();

  const [response] = await Promise.all([
    page.waitForResponse(
      (res) =>
        res.url().includes('/api/orders') && res.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Buat Pesanan' }).click(),
  ]);

  expect(response.status()).toBe(201);
  const payload = (await response.json()) as {
    orderId: string;
    token?: string | null;
  };
  await expect(page).toHaveURL(new RegExp(`/orders/${payload.orderId}`));
  return {
    orderId: payload.orderId,
    orderUrl: page.url(),
    token: payload.token ?? null,
  };
}

function getStockAdjustModalButton(row: Locator) {
  return row.getByRole('button', { name: /Adjust Stok/ });
}

test.describe('Tier 2: PRD Section 9 Live-DB UAT Checklist (E2E_LIVE_DB=1)', () => {
  test.skip(
    !LIVE_DB_ENABLED,
    'Set E2E_LIVE_DB=1 with seeded Supabase/Postgres staging env vars to run full live UAT scenarios.',
  );

  test('A1: Multi-Grind Cart (BUG-01 regression) reduces stock by 2 across identical product+size with different grinds', async ({
    page,
  }) => {
    const stockBefore = await readVariantStockFromDialog(
      page,
      'Fijne Arabica',
      '200g',
    );
    expect(stockBefore).toBeGreaterThanOrEqual(2);

    await addProductVariantToCart(page, {
      productName: 'Fijne Arabica',
      sizeLabel: '200g',
      grindProfile: 'Biji Utuh',
    });
    await addProductVariantToCart(page, {
      productName: 'Fijne Arabica',
      sizeLabel: '200g',
      grindProfile: 'Giling Halus',
    });

    await page.goto('/cart', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-cart-key]')).toHaveCount(2);

    const { orderId } = await submitSelfPickupOnlineOrder(
      page,
      'Pembeli Multi Grind',
    );
    await expect(page.getByRole('heading', { name: orderId })).toBeVisible();
    await expect(page.getByText('Biji Utuh')).toBeVisible();
    await expect(page.getByText('Giling Halus')).toBeVisible();

    const stockAfter = await readVariantStockFromDialog(
      page,
      'Fijne Arabica',
      '200g',
    );
    expect(stockAfter).toBe(stockBefore - 2);
  });

  test('A2: QR Menu (/menu) loads fast on mobile, shows Regular & Member preview, and allows ordering', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const { pageErrors, consoleErrors } = attachRuntimeErrorListeners(page);

    await page.goto('/menu', { waitUntil: 'networkidle' });
    await expect(
      page.getByRole('heading', { name: 'QR Menu Biji Kopi' }),
    ).toBeVisible();
    await expect(page.getByText('Fijne Arabica')).toBeVisible();
    await expect(page.getByText(/Member: Rp/).first()).toBeVisible();

    await page
      .locator('article', { hasText: 'Fijne Arabica' })
      .first()
      .getByRole('button', { name: /Pesan Fijne Arabica/ })
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /Tambah ke Keranjang/ }).click();
    await expect(
      page.getByLabel('Ringkasan keranjang belanja'),
    ).toContainText('1 item');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('A3: Double-click Checkout creates exactly 1 order and decrements stock once (Idempotency)', async ({
    page,
  }) => {
    const stockBefore = await readVariantStockFromDialog(
      page,
      'Robusta Banyumas',
      '200g',
    );
    expect(stockBefore).toBeGreaterThanOrEqual(1);

    await addProductVariantToCart(page, {
      productName: 'Robusta Banyumas',
      sizeLabel: '200g',
      grindProfile: 'Biji Utuh',
    });

    await page.goto('/checkout', { waitUntil: 'networkidle' });
    await page.getByLabel(/Nama Lengkap/).fill('Pembeli Idempotency');
    await page.getByLabel(/Nomor WhatsApp/).fill('081234567891');
    await page.getByLabel(/Self Pick-up/).check();

    let orderPosts = 0;
    page.on('request', (req) => {
      if (req.url().includes('/api/orders') && req.method() === 'POST') {
        orderPosts += 1;
      }
    });

    const submitBtn = page.getByRole('button', { name: 'Buat Pesanan' });
    await submitBtn.dblclick();
    await expect(page).toHaveURL(/\/orders\/PTW-/);
    expect(orderPosts).toBe(1);

    const stockAfter = await readVariantStockFromDialog(
      page,
      'Robusta Banyumas',
      '200g',
    );
    expect(stockAfter).toBe(stockBefore - 1);
  });

  test('A4 & A5: Simulator Paid transitions to Baru + /admin/beta-logs, and Simulator Expired restores stock + /admin/stock-logs', async ({
    browser,
  }) => {
    const adminEmail = requireLiveEnv('E2E_ADMIN_EMAIL');
    const adminPassword = requireLiveEnv('E2E_ADMIN_PASSWORD');

    const guestContext = await browser.newContext();
    const guestPage = await guestContext.newPage();

    // Scenario A4: Simulator Paid -> Baru + Beta Notification Log
    await addProductVariantToCart(guestPage, {
      productName: 'Fijne Arabica',
      sizeLabel: '200g',
      grindProfile: 'Biji Utuh',
    });
    const paidOrder = await submitSelfPickupOnlineOrder(
      guestPage,
      'Pembeli Simulator Paid',
    );
    await guestPage
      .getByRole('button', { name: 'Simulasi Bayar Berhasil (QRIS)' })
      .click();
    await expect(
      guestPage.locator('[aria-current="step"]', { hasText: 'Baru' }),
    ).toBeVisible();
    await expect(guestPage.getByText('Lunas')).toBeVisible();

    // Scenario A5: Simulator Expired -> Kedaluwarsa + Restock
    const stockBeforeExpireOrder = await readVariantStockFromDialog(
      guestPage,
      'Robusta Banyumas',
      '200g',
    );
    await addProductVariantToCart(guestPage, {
      productName: 'Robusta Banyumas',
      sizeLabel: '200g',
      grindProfile: 'Giling Medium',
    });
    const expiredOrder = await submitSelfPickupOnlineOrder(
      guestPage,
      'Pembeli Simulator Expired',
    );
    const stockDuringOrder = await readVariantStockFromDialog(
      guestPage,
      'Robusta Banyumas',
      '200g',
    );
    expect(stockDuringOrder).toBe(stockBeforeExpireOrder - 1);

    await guestPage.goto(expiredOrder.orderUrl, { waitUntil: 'networkidle' });
    await guestPage
      .getByRole('button', { name: 'Simulasi Kedaluwarsa' })
      .click();
    await expect(guestPage.getByText('Pembayaran Kedaluwarsa')).toBeVisible();
    await expect(guestPage.getByRole('link', { name: 'Pesan Ulang' })).toBeVisible();

    const stockAfterExpire = await readVariantStockFromDialog(
      guestPage,
      'Robusta Banyumas',
      '200g',
    );
    expect(stockAfterExpire).toBe(stockBeforeExpireOrder);
    await guestContext.close();

    // Admin verifies /admin/beta-logs and /admin/stock-logs
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    await signInViaAccountPage(adminPage, adminEmail, adminPassword);

    await adminPage.goto('/admin/beta-logs', { waitUntil: 'networkidle' });
    await expect(
      adminPage.getByRole('link', { name: paidOrder.orderId }).first(),
    ).toBeVisible();

    await adminPage.goto('/admin/stock-logs', { waitUntil: 'networkidle' });
    await adminPage
      .getByLabel('Filter Alasan Mutasi')
      .selectOption('order_expired_restock');
    await expect(
      adminPage
        .locator('table')
        .getByRole('link', { name: expiredOrder.orderId })
        .first(),
    ).toBeVisible();
    await adminContext.close();
  });

  test('A6: New signup stays Regular until Admin approves in /admin/members (BUG-03 regression)', async ({
    browser,
  }) => {
    const adminEmail = requireLiveEnv('E2E_ADMIN_EMAIL');
    const adminPassword = requireLiveEnv('E2E_ADMIN_PASSWORD');
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    let testUserEmail = process.env.E2E_REGULAR_EMAIL?.trim() ?? '';
    let testUserPassword = process.env.E2E_REGULAR_PASSWORD?.trim() ?? '';
    let createdUserId: string | null = null;

    if (!testUserEmail || !testUserPassword) {
      if (!supabaseUrl || !serviceRoleKey) {
        test.skip(
          true,
          'Provide either E2E_REGULAR_EMAIL/E2E_REGULAR_PASSWORD or SUPABASE_SERVICE_ROLE_KEY to test fresh email-confirmed signup approval.',
        );
      }

      testUserEmail = `e2e-member-${Date.now()}@patawi-test.local`;
      testUserPassword = `PatawiUat!${Date.now()}`;

      // Verify /account signup shows email verification notice before confirmation
      const signupContext = await browser.newContext();
      const signupPage = await signupContext.newPage();
      await signupPage.goto('/account', { waitUntil: 'networkidle' });
      await signupPage.getByRole('tab', { name: 'Daftar' }).click();
      await signupPage.locator('#register-name').fill('Calon Mitra E2E');
      await signupPage.locator('#register-email').fill(testUserEmail);
      await signupPage.locator('#register-password').fill(testUserPassword);
      await signupPage.getByRole('button', { name: 'Daftar Akun Baru' }).click();
      await expect(
        signupPage.getByText(`Pendaftaran berhasil untuk ${testUserEmail}`),
      ).toBeVisible({ timeout: 15_000 });
      await signupContext.close();

      // Confirm user email via Supabase Admin API (paginated lookup)
      let created: { id: string; email?: string } | undefined;
      for (let pageNum = 1; ; pageNum++) {
        const listRes = await fetch(
          `${supabaseUrl}/auth/v1/admin/users?page=${pageNum}&per_page=100`,
          {
            headers: {
              Authorization: `Bearer ${serviceRoleKey}`,
              apikey: serviceRoleKey!,
            },
          },
        );
        if (!listRes.ok) {
          throw new Error(
            `Supabase admin user list failed (${listRes.status}) on page ${pageNum}.`,
          );
        }
        const listJson = (await listRes.json()) as {
          users?: Array<{ id: string; email?: string }>;
        };
        const pageUsers = listJson.users ?? [];
        created = pageUsers.find(
          (u) => u.email?.toLowerCase() === testUserEmail.toLowerCase(),
        );
        if (created || pageUsers.length < 100) {
          break;
        }
      }
      if (!created) {
        throw new Error(
          `Registered test user ${testUserEmail} was not found in Supabase Auth admin users.`,
        );
      }
      createdUserId = created.id;
      const confirmRes = await fetch(
        `${supabaseUrl}/auth/v1/admin/users/${created.id}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${serviceRoleKey}`,
            apikey: serviceRoleKey!,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email_confirm: true }),
        },
      );
      if (!confirmRes.ok) {
        throw new Error(
          `Failed to confirm test user ${created.id} (${confirmRes.status}).`,
        );
      }
    }

    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();

    try {
      await signInViaAccountPage(userPage, testUserEmail, testUserPassword);
      await expect(
        userPage.getByRole('heading', { name: 'Status: Pelanggan Regular' }),
      ).toBeVisible();

      // Storefront must still show Regular price (no active Member banner)
      await userPage.goto('/', { waitUntil: 'networkidle' });
      await expect(userPage.getByText('Harga Member B2B Aktif')).toBeHidden();

      // Submit Member B2B request -> pending status keeps Regular pricing
      await userPage.goto('/account', { waitUntil: 'networkidle' });
      await userPage
        .getByRole('button', { name: 'Ajukan Akun Member B2B / Reseller' })
        .click();
      const uniqueCafeName = `Kedai E2E ${Date.now()}`;
      await userPage.getByLabel('Nama Usaha / Kedai').fill(uniqueCafeName);
      await userPage.getByLabel('Nomor WhatsApp Aktif').fill('081234567892');
      await userPage.getByRole('button', { name: 'Kirim Pengajuan' }).click();
      await expect(
        userPage.getByRole('heading', {
          name: 'Status: Menunggu Persetujuan Admin',
        }),
      ).toBeVisible();

      await userPage.goto('/', { waitUntil: 'networkidle' });
      await expect(userPage.getByText('Harga Member B2B Aktif')).toBeHidden();

      // Admin approves member in /admin/members
      const adminContext = await browser.newContext();
      const adminPage = await adminContext.newPage();
      await signInViaAccountPage(adminPage, adminEmail, adminPassword);
      await adminPage.goto('/admin/members?memberStatus=pending', {
        waitUntil: 'networkidle',
      });
      const memberItem = adminPage.locator('li', { hasText: uniqueCafeName });
      await expect(memberItem).toBeVisible();
      await memberItem.getByRole('button', { name: 'Setujui Member' }).click();
      await expect(
        adminPage.getByText(new RegExp(`Keanggotaan ${uniqueCafeName} berhasil disetujui`)),
      ).toBeVisible();
      await adminContext.close();

      // Member now sees active B2B pricing on / and /account
      await userPage.goto('/account', { waitUntil: 'networkidle' });
      await expect(
        userPage.getByRole('heading', { name: 'Status: Member B2B Aktif' }),
      ).toBeVisible();
      await userPage.goto('/', { waitUntil: 'networkidle' });
      await expect(userPage.getByText('Harga Member B2B Aktif')).toBeVisible();
    } finally {
      await userContext.close();
      if (createdUserId && supabaseUrl && serviceRoleKey) {
        await fetch(`${supabaseUrl}/auth/v1/admin/users/${createdUserId}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${serviceRoleKey}`,
            apikey: serviceRoleKey,
          },
        }).catch(() => undefined);
      }
    }
  });

  test('A7: Cross-device member order history persists in /account#orders across isolated browser contexts', async ({
    browser,
  }) => {
    const memberEmail = requireLiveEnv('E2E_MEMBER_EMAIL');
    const memberPassword = requireLiveEnv('E2E_MEMBER_PASSWORD');

    const deviceAContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const deviceAPage = await deviceAContext.newPage();
    await signInViaAccountPage(deviceAPage, memberEmail, memberPassword);

    await addProductVariantToCart(deviceAPage, {
      productName: 'Fijne Arabica',
      sizeLabel: '200g',
      grindProfile: 'Giling Medium',
    });
    const { orderId } = await submitSelfPickupOnlineOrder(
      deviceAPage,
      'Member Lintas Perangkat',
    );
    await deviceAContext.close();

    // Fresh mobile context simulating another device (no shared localStorage/cookies)
    const deviceBContext = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const deviceBPage = await deviceBContext.newPage();
    await signInViaAccountPage(deviceBPage, memberEmail, memberPassword);
    await deviceBPage.goto('/account#orders', { waitUntil: 'networkidle' });
    await expect(deviceBPage.getByText(orderId)).toBeVisible();
    await deviceBContext.close();
  });

  test('B1: Concurrent Admin product metadata edit does not overwrite live checkout stock (BUG-04 regression)', async ({
    browser,
  }) => {
    const adminEmail = requireLiveEnv('E2E_ADMIN_EMAIL');
    const adminPassword = requireLiveEnv('E2E_ADMIN_PASSWORD');

    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    await signInViaAccountPage(adminPage, adminEmail, adminPassword);
    await adminPage.goto('/admin/products', { waitUntil: 'networkidle' });

    const productCard = adminPage
      .locator('article', { hasText: 'Fijne Arabica' })
      .first();
    await productCard.getByRole('button', { name: 'Edit Fijne Arabica' }).click();
    const drawer = adminPage.getByRole('dialog');
    await expect(drawer).toBeVisible();
    // Ensure editor drawer exposes zero editable stock inputs
    await expect(drawer.locator('input[name*="stock"]')).toHaveCount(0);

    // Concurrent customer checkout happens while Admin drawer is open
    const customerContext = await browser.newContext();
    const customerPage = await customerContext.newPage();
    const stockBefore = await readVariantStockFromDialog(
      customerPage,
      'Fijne Arabica',
      '200g',
    );
    await addProductVariantToCart(customerPage, {
      productName: 'Fijne Arabica',
      sizeLabel: '200g',
      grindProfile: 'Biji Utuh',
    });
    await submitSelfPickupOnlineOrder(customerPage, 'Pembeli Concurrent');
    await customerContext.close();

    // Admin now saves metadata update from the previously opened drawer
    const notesInput = drawer.getByLabel('Catatan Rasa (Tasting Notes)');
    const originalNotes = await notesInput.inputValue();
    await notesInput.fill(`${originalNotes} (Uji Konkurensi)`);
    await drawer.getByRole('button', { name: 'Simpan Perubahan' }).click();
    await expect(drawer).toBeHidden();

    // Reload /admin/products and verify live stock stayed at stockBefore - 1
    await adminPage.reload({ waitUntil: 'networkidle' });
    await expect(
      adminPage
        .locator('article', { hasText: 'Fijne Arabica' })
        .first()
        .locator('li', { hasText: '200g' }),
    ).toContainText(`Stok: ${stockBefore - 1}`);

    // Restore original tasting notes
    await adminPage
      .locator('article', { hasText: 'Fijne Arabica' })
      .first()
      .getByRole('button', { name: 'Edit Fijne Arabica' })
      .click();
    const restoreDrawer = adminPage.getByRole('dialog');
    await restoreDrawer
      .getByLabel('Catatan Rasa (Tasting Notes)')
      .fill(originalNotes);
    await restoreDrawer
      .getByRole('button', { name: 'Simpan Perubahan' })
      .click();
    await expect(restoreDrawer).toBeHidden();
    await adminContext.close();
  });

  test('B2 & B3: Admin delta stock adjust + stock ledger + orders pagination & filters', async ({
    browser,
  }) => {
    const adminEmail = requireLiveEnv('E2E_ADMIN_EMAIL');
    const adminPassword = requireLiveEnv('E2E_ADMIN_PASSWORD');

    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    await signInViaAccountPage(adminPage, adminEmail, adminPassword);

    // B2: Delta Stock Adjust +3 and revert -3
    await adminPage.goto('/admin/products', { waitUntil: 'networkidle' });
    const variantRow = adminPage
      .locator('article', { hasText: 'Robusta Banyumas' })
      .first()
      .locator('li', { hasText: '200g' });
    const stockMatch = (await variantRow.innerText()).match(/Stok:\s*(\d+)/);
    const initialStock = stockMatch ? Number(stockMatch[1]) : 0;

    await getStockAdjustModalButton(variantRow).click();
    const adjustDialog = adminPage.getByRole('dialog');
    await expect(adjustDialog).toBeVisible();
    await adjustDialog.getByLabel('Perubahan Stok (Delta +/-)').fill('3');
    await adjustDialog
      .getByLabel('Catatan Mutasi')
      .fill('UAT delta tambah stok sangrai');
    await adjustDialog
      .getByRole('button', { name: 'Simpan Penyesuaian' })
      .click();
    await expect(adjustDialog).toBeHidden();
    await expect(variantRow).toContainText(`Stok: ${initialStock + 3}`);

    await adminPage.goto('/admin/stock-logs', { waitUntil: 'networkidle' });
    const stockTable = adminPage.locator('table');
    await expect(stockTable).toBeVisible();
    await expect(
      stockTable.getByText('UAT delta tambah stok sangrai').first(),
    ).toBeVisible();
    await expect(stockTable.getByText(adminEmail).first()).toBeVisible();

    // Revert +3 delta
    await adminPage.goto('/admin/products', { waitUntil: 'networkidle' });
    await getStockAdjustModalButton(variantRow).click();
    const revertDialog = adminPage.getByRole('dialog');
    await revertDialog.getByLabel('Perubahan Stok (Delta +/-)').fill('-3');
    await revertDialog
      .getByLabel('Catatan Mutasi')
      .fill('UAT delta kembalikan stok');
    await revertDialog
      .getByRole('button', { name: 'Simpan Penyesuaian' })
      .click();
    await expect(revertDialog).toBeHidden();

    // B3: Admin Orders filter, search, and pagination check
    await adminPage.goto('/admin/orders', { waitUntil: 'networkidle' });
    await adminPage.getByRole('button', { name: 'Baru', exact: true }).click();
    await adminPage.getByRole('button', { name: 'Semua', exact: true }).click();
    await adminPage
      .getByLabel('Cari ID Pesanan, Nama, atau WhatsApp')
      .fill('PTW-');
    await adminPage.getByRole('button', { name: 'Terapkan' }).click();
    await expect(adminPage.locator('article').first()).toBeVisible();

    const loadMoreBtn = adminPage.getByRole('button', {
      name: 'Muat Lebih Banyak',
    });
    if (await loadMoreBtn.isVisible().catch(() => false)) {
      const beforeCount = await adminPage.locator('article').count();
      await loadMoreBtn.click();
      await expect(adminPage.locator('article')).not.toHaveCount(beforeCount);
    }

    await adminContext.close();
  });

  test('B4: Soft delete product hides it from catalog while preserving existing orders intact', async ({
    browser,
  }) => {
    const adminEmail = requireLiveEnv('E2E_ADMIN_EMAIL');
    const adminPassword = requireLiveEnv('E2E_ADMIN_PASSWORD');

    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    await signInViaAccountPage(adminPage, adminEmail, adminPassword);
    await adminPage.goto('/admin/products', { waitUntil: 'networkidle' });

    const tempName = `UAT Archive Bean ${Date.now()}`;
    const tempSku = `PTW-UAT-${Date.now().toString().slice(-6)}`;

    await adminPage.getByRole('button', { name: 'Tambah Produk' }).click();
    const drawer = adminPage.getByRole('dialog');
    await drawer.getByLabel('Nama Produk').fill(tempName);
    await drawer.getByLabel('SKU Varian').fill(tempSku);
    await drawer.getByLabel('Harga Regular (Rp)').fill('90000');
    await drawer.getByLabel('Harga Member (Rp)').fill('75000');
    await drawer.getByRole('button', { name: 'Simpan Produk Baru' }).click();
    await expect(drawer).toBeHidden();

    // Add initial stock so a customer can purchase it before soft delete
    const tempCard = adminPage.locator('article', { hasText: tempName }).first();
    await getStockAdjustModalButton(tempCard).click();
    const adjustStockDialog = adminPage.getByRole('dialog');
    await adjustStockDialog
      .getByLabel('Perubahan Stok (Delta +/-)')
      .fill('2');
    await adjustStockDialog
      .getByLabel('Catatan Mutasi')
      .fill('Stok uji soft delete');
    await adjustStockDialog
      .getByRole('button', { name: 'Simpan Penyesuaian' })
      .click();
    await expect(adjustStockDialog).toBeHidden();
    await expect(tempCard).toContainText('Stok: 2');

    // Customer purchases the temporary product
    const customerContext = await browser.newContext();
    const customerPage = await customerContext.newPage();
    await addProductVariantToCart(customerPage, {
      productName: tempName,
      sizeLabel: '200g',
      grindProfile: 'Biji Utuh',
    });
    const orderInfo = await submitSelfPickupOnlineOrder(
      customerPage,
      'Pembeli Soft Delete',
    );

    // Admin soft-deletes (archives) the product
    await tempCard.getByRole('button', { name: `Arsipkan ${tempName}` }).click();
    const confirmDialog = adminPage.getByRole('dialog');
    await confirmDialog
      .getByRole('button', { name: 'Ya, Arsipkan Produk' })
      .click();
    await expect(confirmDialog).toBeHidden();

    // Product is gone from public catalog and QR menu
    await customerPage.goto('/', { waitUntil: 'networkidle' });
    await expect(customerPage.getByText(tempName)).toBeHidden();
    await customerPage.goto('/menu', { waitUntil: 'networkidle' });
    await expect(customerPage.getByText(tempName)).toBeHidden();

    // Historical order detail & admin order view remain completely intact
    await customerPage.goto(orderInfo.orderUrl, { waitUntil: 'networkidle' });
    await expect(customerPage.getByText(tempName)).toBeVisible();

    await adminPage.goto(`/admin/orders?q=${encodeURIComponent(orderInfo.orderId)}`, {
      waitUntil: 'networkidle',
    });
    await expect(adminPage.getByText(tempName)).toBeVisible();

    await customerContext.close();
    await adminContext.close();
  });
});
