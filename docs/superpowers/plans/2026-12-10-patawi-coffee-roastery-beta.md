# Patawi Coffee Roastery Beta Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a complete, PostgreSQL-backed working beta of the Patawi Coffee Roastery platform (public storefront, `/menu` QR menu, checkout with atomic inventory reservation, B2B member portal, payment simulator/webhook adapter, and operational admin console) ready for Vercel Staging UAT and portable to client VPS via Docker.

**Architecture:** Single Next.js App Router (TypeScript + Tailwind CSS) monorepo connecting directly to Supabase PostgreSQL via the port 6543 Transaction Pooler (`prepare: false`) for server-side Route Handlers, combined with Supabase SSR Auth for stateless session/RBAC verification. All writes are strictly server-side behind Zod validation, rate-limiting, and idempotency keys; adapters isolate staging drivers (`simulator`, `mock_preview`, `memory`) from production drivers (`midtrans`/`xendit`, `fonnte`, `upstash`, `turnstile`) with a fail-fast production startup guard.

**Tech Stack:** Next.js 15/16 (App Router, `output: 'standalone'`), TypeScript, Tailwind CSS, `postgres` (Postgres.js), `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `@phosphor-icons/react`, `vitest`, `@playwright/test`, Docker + Caddy.

**Spec:** [PRD.md](../../../PRD.md), [DESIGN.md](../../../DESIGN.md), [brand-guidelines.md](../../brand-guidelines.md)

## Global Constraints
- **Fail-Fast Production Guard:** App startup and API handlers must throw if `APP_ENV === 'production'` while `PAYMENT_DRIVER === 'simulator'`, `TURNSTILE_ENABLED !== 'true'`, or `RATE_LIMIT_DRIVER === 'memory'`.
- **Supabase Pooler & Security:** Use Transaction Pooler (`port 6543`) with `{ prepare: false, max: 2 }` in serverless runtime; enable RLS on every `public` table using `TO anon` / `TO authenticated` and `(select auth.uid())` (never `auth.role()`, never `user_metadata` for RBAC). Zero direct browser writes to database tables.
- **Zero `BUG-01`..`BUG-12` Regressions:** Support multi-grind cart lines sharing one `variant_id` with consistent `ORDER BY id FOR UPDATE` lock ordering; never include `stock` in admin product metadata `PUT`; enforce email confirmation + `member_status === 'active'` before applying member pricing; keep external HTTP calls outside SQL transactions.
- **UI/UX & Antislop (`during` mode):** Apply `DESIGN.md` tokens (`#3E2723` Espresso, `#F5EDE4` Cream, `#D99B52` Caramel, `#8C541A` text-safe Amber) and `Playfair Display` + `Inter` (`tabular-nums`). Zero em dashes (`—`) in UI copy, zero emoji UI icons (`@phosphor-icons/react` only), `>= 44px` mobile touch targets, explicit empty/loading/error states on every view, and verified WCAG AA contrast.
- **Code Hygiene (`antislop-code`):** No decorative comment banners, no step-by-step narration comments, no JSDoc echoing signatures; keep concise 1-line "why" comments for locks, idempotency, security boundaries, and fail-closed guards.

## Review Focus
- **Aggregate Multi-Grind Stock Overflow:** Cart containing 3x `Fijne 200g Biji Utuh` + 3x `Fijne 200g Giling Halus` when variant `stock = 5` must fail cleanly in `POST /api/orders` and block `+` increment in UI (`Task 5`, `Task 10`).
- **Concurrent Admin Product Edit vs Checkout (`BUG-04`):** `PUT /api/admin/products` with stale `version` returns `409 Conflict` and never writes `stock`, preserving concurrent checkout decrements (`Task 8`).
- **Member Privilege Escalation (`BUG-03`):** Newly registered user (even with confirmed email) or `pending`/`suspended` member receives Regular pricing until Admin sets `member_status = 'active'` (`Task 5`, `Task 7`).
- **Webhook Replay & Expiry Cron Race:** Duplicate `POST /api/webhooks/payment` for the same `event_id` is a safe no-op (`200`), and `POST /api/cron/expire-orders` skips orders already transitioned to `Baru`/`paid` (`Task 6`).
- **Malformed Input & Path Traversal:** WA strings like `0------`, `+62812`, or `123` normalize/fail strictly (`628` + 9-15 digits), and `image_url` rejects `../`, `javascript:`, or untrusted hosts (`Task 4`).

---

## File Structure

```text
d:\Project\PatawiBrewspace\
├── DESIGN.md
├── PRD.md
├── .env.example
├── next.config.ts
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── playwright.config.ts
├── Dockerfile
├── docker-compose.yml
├── Caddyfile
├── vercel.json
├── docs/
│   ├── brand-guidelines.md
│   ├── HANDOVER.md
│   ├── UAT_CHECKLIST.md
│   └── superpowers/plans/2026-12-10-patawi-coffee-roastery-beta.md
├── public/img/
│   ├── fijne.png (or labeled SVG placeholder until client photo swap)
│   ├── mazzel.png
│   ├── robusta.png
│   └── placeholder-bean.svg
├── supabase/migrations/
│   ├── 001_commercial_schema.sql
│   └── 002_seed_catalog.sql
├── src/
│   ├── app/
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   ├── (public)/
│   │   │   ├── page.tsx
│   │   │   ├── menu/page.tsx
│   │   │   ├── cart/page.tsx
│   │   │   └── checkout/page.tsx
│   │   ├── orders/
│   │   │   ├── lookup/page.tsx
│   │   │   └── [id]/page.tsx
│   │   ├── account/page.tsx
│   │   ├── admin/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx
│   │   │   ├── orders/page.tsx
│   │   │   ├── products/page.tsx
│   │   │   ├── stock-logs/page.tsx
│   │   │   ├── members/page.tsx
│   │   │   └── beta-logs/page.tsx
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── catalog/route.ts
│   │       ├── shipping/quote/route.ts
│   │       ├── orders/route.ts
│   │       ├── orders/lookup/route.ts
│   │       ├── me/route.ts
│   │       ├── me/orders/route.ts
│   │       ├── me/member-request/route.ts
│   │       ├── webhooks/payment/route.ts
│   │       ├── dev/simulate-payment/route.ts
│   │       ├── cron/expire-orders/route.ts
│   │       └── admin/
│   │           ├── overview/route.ts
│   │           ├── orders/route.ts
│   │           ├── orders/[id]/status/route.ts
│   │           ├── products/route.ts
│   │           ├── products/[id]/route.ts
│   │           ├── variants/[id]/stock/route.ts
│   │           ├── stock-movements/route.ts
│   │           ├── members/route.ts
│   │           ├── members/[id]/route.ts
│   │           ├── settings/route.ts
│   │           └── beta-logs/route.ts
│   ├── components/
│   │   ├── layout/ (Header, MobileBottomNav, StickyCartBar, AdminShell)
│   │   ├── catalog/ (StoreStatusBanner, MemberBanner, ProductCard, VariantGrindSheet, QrMenuList)
│   │   ├── cart/ (CartProvider, CartItemRow, CheckoutForm, ShippingQuoteSummary)
│   │   ├── orders/ (OrderStepper, PaymentCountdown, SimulatorPanel, OrderDetailView)
│   │   ├── account/ (AuthTabs, MembershipCard, MemberRequestForm, OrderHistoryList)
│   │   └── admin/ (StoreTogglePanel, OrdersTable, OrderTransitionModal, ProductEditorDrawer, StockAdjustModal)
│   └── lib/
│       ├── config/env.ts
│       ├── db/client.ts
│       ├── auth/supabase-server.ts
│       ├── auth/guards.ts
│       ├── validators/ (common.ts, catalog.ts, checkout.ts, admin.ts)
│       ├── adapters/ (payment.ts, whatsapp.ts, ratelimit.ts, turnstile.ts)
│       └── services/ (catalog.ts, shipping.ts, checkout.ts, order-state.ts, inventory.ts, admin-orders.ts)
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

---

## Phase 1: Foundation, Environment Guard & Supabase Schema

### Task 1: Project Scaffolding, Token CSS & Fail-Fast Env Config

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.env.example`
- Create: `src/lib/config/env.ts`, `src/app/globals.css`, `src/app/layout.tsx`
- Test: `tests/unit/env.test.ts`

**Interfaces:**
- Produces: `getServerEnv(): ServerEnv`, `assertRuntimeConfig(): void` in `src/lib/config/env.ts`

- [ ] **Step 1: Write the failing test for production fail-fast guard**
```ts
// tests/unit/env.test.ts
import { describe, expect, it } from 'vitest';
import { validateEnvConfig } from '@/lib/config/env';

describe('validateEnvConfig', () => {
  it('rejects simulator payment driver when APP_ENV is production', () => {
    expect(() =>
      validateEnvConfig({
        APP_ENV: 'production',
        APP_BASE_URL: 'https://patawi.id',
        NEXT_PUBLIC_SUPABASE_URL: 'https://proj.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
        DATABASE_URL: 'postgresql://user:pass@host:6543/postgres',
        PAYMENT_DRIVER: 'simulator',
        WHATSAPP_DRIVER: 'fonnte',
        RATE_LIMIT_DRIVER: 'upstash',
        TURNSTILE_ENABLED: 'true',
        CRON_SECRET: 'a'.repeat(64),
      }),
    ).toThrow(/PAYMENT_DRIVER=simulator/);
  });

  it('rejects memory rate limit and disabled turnstile in production', () => {
    expect(() =>
      validateEnvConfig({
        APP_ENV: 'production',
        APP_BASE_URL: 'https://patawi.id',
        NEXT_PUBLIC_SUPABASE_URL: 'https://proj.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
        DATABASE_URL: 'postgresql://user:pass@host:6543/postgres',
        PAYMENT_DRIVER: 'midtrans',
        WHATSAPP_DRIVER: 'fonnte',
        RATE_LIMIT_DRIVER: 'memory',
        TURNSTILE_ENABLED: 'false',
        CRON_SECRET: 'a'.repeat(64),
      }),
    ).toThrow(/RATE_LIMIT_DRIVER|TURNSTILE_ENABLED/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `npx vitest run tests/unit/env.test.ts`
Expected: FAIL with missing module `@/lib/config/env`

- [ ] **Step 3: Scaffold Next.js + Tailwind + Vitest and implement `src/lib/config/env.ts`**
Initialize Next.js App Router TypeScript project (`next`, `react`, `react-dom`, `zod`, `postgres`, `@supabase/supabase-js`, `@supabase/ssr`, `@phosphor-icons/react`, `vitest`, `@playwright/test`) with pinned versions and lockfile. Configure `next.config.ts` with `output: 'standalone'` and `images: { unoptimized: false }`. Implement `validateEnvConfig(raw: Record<string, string | undefined>)` in `src/lib/config/env.ts` validating `.env.example` keys and throwing explicitly when `APP_ENV === 'production'` uses `simulator`, `memory`, `mock_preview` (warn or reject unless intended), or `TURNSTILE_ENABLED !== 'true'`. Write `src/app/globals.css` with the 3-layer CSS tokens from `DESIGN.md`, `cursor: pointer` base rules, and `Playfair Display` + `Inter` (`next/font/google`) in `src/app/layout.tsx`.

- [ ] **Step 4: Run test to verify it passes**
Run: `npx vitest run tests/unit/env.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**
```bash
git add package.json package-lock.json tsconfig.json next.config.ts vitest.config.ts .env.example src/lib/config/env.ts src/app/globals.css src/app/layout.tsx tests/unit/env.test.ts
git commit -m "chore: scaffold Next.js project with design tokens and fail-fast env guard"
```

---

### Task 2: Database Client (Port 6543 Pooler) & Health Check Endpoint

**Files:**
- Create: `src/lib/db/client.ts`, `src/app/api/health/route.ts`
- Test: `tests/unit/health.test.ts`

**Interfaces:**
- Consumes: `getServerEnv()` from `src/lib/config/env.ts`
- Produces: `getSql(): postgres.Sql` in `src/lib/db/client.ts`, `GET /api/health`

- [ ] **Step 1: Write the failing test for `/api/health`**
```ts
// tests/unit/health.test.ts
import { describe, expect, it, vi } from 'vitest';
import { checkDatabaseHealth } from '@/app/api/health/route';

describe('checkDatabaseHealth', () => {
  it('returns 200 ok when SELECT 1 succeeds', async () => {
    const res = await checkDatabaseHealth(async () => [{ '?column?': 1 }]);
    expect(res.status).toBe(200);
  });

  it('returns 503 degraded when DB query throws', async () => {
    const res = await checkDatabaseHealth(async () => {
      throw new Error('connection refused');
    });
    expect(res.status).toBe(503);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `npx vitest run tests/unit/health.test.ts`
Expected: FAIL with missing module

- [ ] **Step 3: Implement `src/lib/db/client.ts` and `src/app/api/health/route.ts`**
Use `postgres(env.DATABASE_URL, { prepare: false, max: 2, idle_timeout: 20, connect_timeout: 10 })` stored on `globalThis` singleton so serverless hot-reloads/invocations do not exhaust Supabase pooler connections (`conn-pooling`, `conn-prepared-statements`). Call `assertRuntimeConfig()` on boot/module load. Implement `GET /api/health` executing `SELECT 1` and returning `503` on error.

- [ ] **Step 4: Run test to verify it passes**
Run: `npx vitest run tests/unit/health.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**
```bash
git add src/lib/db/client.ts src/app/api/health/route.ts tests/unit/health.test.ts
git commit -m "feat: add pooled postgres client and /api/health DB probe"
```

---

### Task 3: Normalized PostgreSQL Schema, RLS Policies & 14-Variant Seed

**Files:**
- Create: `supabase/migrations/001_commercial_schema.sql`
- Create: `supabase/migrations/002_seed_catalog.sql`
- Create: `public/img/placeholder-bean.svg` (and placeholder PNGs/SVGs for `fijne`, `mazzel`, `robusta`)
- Test: `tests/integration/schema-rls.test.ts`

**Interfaces:**
- Produces: Normalized schema for `user_profiles`, `categories`, `roast_levels`, `products`, `product_variants`, `store_settings`, `orders`, `order_items`, `stock_movements`, `order_status_logs`, `payment_webhook_events`, `notification_logs`, trigger `on_auth_user_created`, and RLS policies.

- [ ] **Step 1: Write the integration test verifying schema constraints, trigger defaults, and RLS isolation**
Test against Supabase local/staging DB (`TEST_DATABASE_URL`):
- `price_member > price_regular` fails `CHECK` constraint.
- `stock < 0` fails `CHECK` constraint.
- New `auth.users` insert creates `user_profiles` with `role = 'customer'` and `member_status = 'none'`.
- `anon` role `INSERT`/`UPDATE` on `products`, `product_variants`, `orders`, `user_profiles` is rejected by RLS.
- `authenticated` user A cannot `SELECT` user B's `orders` or `order_items`.

- [ ] **Step 2: Run test to verify it fails**
Run: `npx vitest run tests/integration/schema-rls.test.ts`
Expected: FAIL (tables do not exist yet)

- [ ] **Step 3: Author `001_commercial_schema.sql` and `002_seed_catalog.sql`**
Include every table and `CHECK` constraint from `PRD.md` §6.2 plus `supabase-postgres-best-practices` requirements:
- Explicit FK indexes on `products(category_id)`, `products(roast_id)`, `product_variants(product_id)`, `order_items(order_id)`, `order_items(variant_id)`, `stock_movements(variant_id, created_at desc)`, `order_status_logs(order_id, created_at desc)`.
- Partial index `orders_pending_expiry_idx ON orders (expires_at) WHERE status = 'Menunggu Pembayaran'` and `products_active_idx ON products (category_id, roast_id) WHERE is_active = true AND deleted_at IS NULL`.
- Enable RLS on all 12 `public` tables; grant `SELECT` ONLY via `TO anon, authenticated` on active catalog & `store_settings`, and `TO authenticated` with `((select auth.uid()) = user_id)` on own `user_profiles`, `orders`, `order_items`. Zero browser `INSERT`/`UPDATE`/`DELETE` policies.
- Trigger function `public.handle_new_user()` (`SECURITY DEFINER` in `private` or locked `search_path = public`) inserting `role = 'customer'`, `member_status = 'none'` on `auth.users` insert; revoke `EXECUTE` from `PUBLIC`.
- Seed 3+ categories, 3 roast levels (`Light`, `Medium`, `Dark`), Patawi products (`Fijne`, `Mazzel`, `Robusta`, etc.) totaling **14 variants** (`200g`/`500g`/`1000g`) + initial `stock_movements` (`initial_stock`) + `store_settings` (`store_status`, `shipping_config`, `payment_config`).
- Run migrations + `supabase db advisors` (or MCP `get_advisors`) to verify zero security/RLS warnings.

- [ ] **Step 4: Run integration test to verify it passes**
Run: `npx vitest run tests/integration/schema-rls.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**
```bash
git add supabase/migrations/001_commercial_schema.sql supabase/migrations/002_seed_catalog.sql public/img/ tests/integration/schema-rls.test.ts
git commit -m "feat: add normalized Postgres schema, RLS policies, and 14-variant Patawi seed"
```

---

## Phase 2: Shared Validators, Adapters & Transactional Core API

### Task 4: Shared Zod Validators & Adapter Layer

**Files:**
- Create: `src/lib/validators/common.ts`, `src/lib/validators/checkout.ts`, `src/lib/validators/admin.ts`
- Create: `src/lib/adapters/payment.ts`, `src/lib/adapters/whatsapp.ts`, `src/lib/adapters/ratelimit.ts`, `src/lib/adapters/turnstile.ts`
- Test: `tests/unit/validators.test.ts`, `tests/unit/adapters.test.ts`

**Interfaces:**
- Produces:
  - `normalizeWhatsappNumber(raw: string): string` (validates `628` + 9-15 digits; rejects `0------`)
  - `safeImageUrlSchema` (allows `/img/...` without `..`, or configured HTTPS Supabase Storage host)
  - `checkoutInputSchema`, `productUpsertSchema` (no `stock` field), `stockAdjustSchema`
  - `getPaymentAdapter()`, `getWhatsappAdapter()`, `getRateLimiter()`, `verifyTurnstileToken()`

- [ ] **Step 1: Write failing unit tests for WA normalization, image URL validation, and adapters**
Cover `081234567890` -> `6281234567890`, `+62 812-3456-7890` -> `6281234567890`, rejecting `0------` and `12345`, rejecting `../etc/passwd` and `javascript:alert(1)`, rejecting `price_member > price_regular`, and testing `memory` rate limiter window + `simulator` payment adapter signature generation/verification.

- [ ] **Step 2: Run tests to verify they fail**
Run: `npx vitest run tests/unit/validators.test.ts tests/unit/adapters.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement validators and adapters**
Implement `payment.ts` (`simulator` + `midtrans` Snap/HMAC-SHA512 webhook verification + `xendit` stub interface), `whatsapp.ts` (`mock_preview` persisting to `notification_logs` + `fonnte` HTTP client), `ratelimit.ts` (`memory` sliding window + `upstash` REST client), and `turnstile.ts` (bypass when `TURNSTILE_ENABLED=false` in staging; Cloudflare siteverify POST in production).

- [ ] **Step 4: Run tests to verify they pass**
Run: `npx vitest run tests/unit/validators.test.ts tests/unit/adapters.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**
```bash
git add src/lib/validators/ src/lib/adapters/ tests/unit/validators.test.ts tests/unit/adapters.test.ts
git commit -m "feat: add shared Zod validators and payment/whatsapp/ratelimit/turnstile adapters"
```

---

### Task 5: Catalog API, Shipping Quote & Atomic Checkout (`FOR UPDATE` + Multi-Grind)

**Files:**
- Create: `src/lib/services/catalog.ts`, `src/lib/services/shipping.ts`, `src/lib/services/checkout.ts`
- Create: `src/app/api/catalog/route.ts`, `src/app/api/shipping/quote/route.ts`, `src/app/api/orders/route.ts`
- Test: `tests/integration/checkout.test.ts`

**Interfaces:**
- Consumes: `getSql()`, `checkoutInputSchema`, `getPaymentAdapter()`, `getRateLimiter()`, `verifyTurnstileToken()`
- Produces: `getPublicCatalog()`, `calculateShippingQuote(input)`, `placeOrderAtomic(input, actor)`

- [ ] **Step 1: Write failing integration tests for checkout & multi-grind concurrency**
Test in `tests/integration/checkout.test.ts`:
1. **BUG-01 Regression:** Cart with `Fijne 200g Biji Utuh (qty 1)` + `Fijne 200g Giling Halus (qty 1)` succeeds in one order and reduces variant `stock` by 2, creating 2 `order_items` and 1 `stock_movements` (`order_reserve`).
2. **Aggregate Stock Guard:** `qty 3 + qty 3` on a variant with `stock = 5` rolls back completely and returns `409 Conflict` (`Stok tidak cukup`).
3. **Idempotency:** Sending identical `Idempotency-Key` twice returns the same `order_id` (`200`/`201`) and decrements stock only once.
4. **BUG-03 Member Guard:** Authenticated user with `member_status = 'pending'` gets `is_member_pricing = false` and Regular `unit_price`; user with `member_status = 'active'` gets `is_member_pricing = true` and `price_member`.
5. **Fail-Closed Store Status:** When `store_status.is_open = false`, `POST /api/orders` rejects with `409` and `closed_message`.
6. **Concurrent Checkout Race:** Two parallel `Promise.all` checkouts on a variant with `stock = 1` result in 1 success and 1 `409` (no negative stock, no deadlock).

- [ ] **Step 2: Run test to verify it fails**
Run: `npx vitest run tests/integration/checkout.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `catalog.ts`, `shipping.ts`, `checkout.ts` and Route Handlers**
In `checkout.ts`:
1. Verify rate limit, Turnstile, and existing `idempotency_key` first.
2. Aggregate required quantities per unique `variant_id`, sort `variant_ids` ascending (`[...variantIds].sort()`).
3. Inside `sql.begin(...)`:
   - Check `store_settings` `store_status` (`is_open === true`, fail-closed if missing).
   - `SELECT id, product_id, size_grams, weight_grams, price_regular, price_member, stock, is_active FROM product_variants WHERE id = ANY($1) ORDER BY id FOR UPDATE`.
   - Resolve `is_member_pricing` from `user_profiles` ONLY if authenticated AND `email_confirmed_at` present AND `member_status === 'active'`.
   - Compute `subtotal`, `shipping_cost`, `grand_total` purely on server.
   - Deduct `stock` per unique `variant_id`, insert `orders` (`token_hash = sha256(rawToken)`), `order_items`, `stock_movements`, and initial `order_status_logs`.
4. **After transaction commits**, call `paymentAdapter.createPayment(...)` and update `orders.payment_ref` / `payment_url` (never hold DB row locks during HTTP calls).

- [ ] **Step 4: Run test to verify it passes**
Run: `npx vitest run tests/integration/checkout.test.ts`
Expected: PASS (all 6 scenarios)

- [ ] **Step 5: Commit**
```bash
git add src/lib/services/catalog.ts src/lib/services/shipping.ts src/lib/services/checkout.ts src/app/api/catalog/ src/app/api/shipping/ src/app/api/orders/route.ts tests/integration/checkout.test.ts
git commit -m "feat: implement catalog, shipping quote, and atomic multi-grind checkout"
```

---

### Task 6: Order Lookup, State Machine, Payment Webhook, Simulator & Expiry Cron

**Files:**
- Create: `src/lib/services/order-state.ts`
- Create: `src/app/api/orders/lookup/route.ts`, `src/app/api/webhooks/payment/route.ts`, `src/app/api/dev/simulate-payment/route.ts`, `src/app/api/cron/expire-orders/route.ts`
- Test: `tests/unit/order-state.test.ts`, `tests/integration/webhook-cron.test.ts`

**Interfaces:**
- Produces: `ALLOWED_TRANSITIONS`, `transitionOrderStatus(...)`, `processPaymentWebhook(...)`, `expireTimedOutOrders(...)`

- [ ] **Step 1: Write failing tests for state machine transitions, webhook idempotency, and restock**
Test:
- Invalid jumps (`Selesai -> Baru`, `Kedaluwarsa -> Baru`) throw `InvalidTransitionError`.
- `POST /api/webhooks/payment` transitions `Menunggu Pembayaran -> Baru` (`payment_status = 'paid'`), logs `notification_logs` (`mock_preview`), and ignores duplicate `event_id`.
- `POST /api/dev/simulate-payment` returns `404`/`403` when `APP_ENV === 'production'` or `PAYMENT_DRIVER !== 'simulator'`.
- `POST /api/cron/expire-orders` rejects missing/wrong `CRON_SECRET` (`401`), moves expired `Menunggu Pembayaran` orders to `Kedaluwarsa`, and restocks `product_variants` + records `order_expired_restock`.

- [ ] **Step 2: Run tests to verify they fail**
Run: `npx vitest run tests/unit/order-state.test.ts tests/integration/webhook-cron.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `order-state.ts` and the 4 API endpoints**
Enforce `SELECT ... FROM orders WHERE id = $1 FOR UPDATE` on every state transition, consistent `ORDER BY variant_id` lock when restocking `order_items`, and `INSERT INTO payment_webhook_events (event_id, ...) ON CONFLICT DO NOTHING` before mutating order status.

- [ ] **Step 4: Run tests to verify they pass**
Run: `npx vitest run tests/unit/order-state.test.ts tests/integration/webhook-cron.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**
```bash
git add src/lib/services/order-state.ts src/app/api/orders/lookup/ src/app/api/webhooks/ src/app/api/dev/ src/app/api/cron/ tests/unit/order-state.test.ts tests/integration/webhook-cron.test.ts
git commit -m "feat: add order state machine, idempotent payment webhook, simulator, and expiry cron"
```

---

### Task 7: Auth SSR Helpers, Customer Profile & Member Approval Workflow

**Files:**
- Create: `src/lib/auth/supabase-server.ts`, `src/lib/auth/guards.ts`
- Create: `src/app/api/me/route.ts`, `src/app/api/me/orders/route.ts`, `src/app/api/me/member-request/route.ts`
- Test: `tests/integration/auth-member.test.ts`

**Interfaces:**
- Produces: `requireUser(req)`, `requireAdmin(req)`, `GET /api/me`, `GET /api/me/orders`, `POST /api/me/member-request`

- [ ] **Step 1: Write failing tests for auth RBAC, confirmed email check, and cursor-paginated `/api/me/orders`**
Verify unauthenticated requests receive `401`, customer requests to admin guard receive `403`, and `POST /api/me/member-request` sets `member_status = 'pending'` (never `'active'`) while validating normalized `phone_wa` and `business_name`.

- [ ] **Step 2: Run test to verify it fails**
Run: `npx vitest run tests/integration/auth-member.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `@supabase/ssr` server client, guards, and `/api/me/*` routes**
Use `supabase.auth.getUser()` (not unverified `getSession()`) to verify JWT with Supabase Auth server, then read `public.user_profiles` for `role` and `member_status`. Implement cursor pagination `(created_at, id)` on `/api/me/orders`.

- [ ] **Step 4: Run test to verify it passes**
Run: `npx vitest run tests/integration/auth-member.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**
```bash
git add src/lib/auth/ src/app/api/me/ tests/integration/auth-member.test.ts
git commit -m "feat: add SSR auth guards, member request workflow, and user order history API"
```

---

### Task 8: Admin Operations API + Graphify Knowledge Graph Checkpoint 1

**Files:**
- Create: `src/lib/services/inventory.ts`, `src/lib/services/admin-orders.ts`
- Create: `src/app/api/admin/overview/route.ts`, `src/app/api/admin/orders/route.ts`, `src/app/api/admin/orders/[id]/status/route.ts`, `src/app/api/admin/products/route.ts`, `src/app/api/admin/products/[id]/route.ts`, `src/app/api/admin/variants/[id]/stock/route.ts`, `src/app/api/admin/stock-movements/route.ts`, `src/app/api/admin/members/route.ts`, `src/app/api/admin/members/[id]/route.ts`, `src/app/api/admin/settings/route.ts`, `src/app/api/admin/beta-logs/route.ts`
- Test: `tests/integration/admin-api.test.ts`

**Interfaces:**
- Consumes: `requireAdmin()`, `transitionOrderStatus()`, `productUpsertSchema`, `stockAdjustSchema`
- Produces: Full Admin API surface with optimistic product locking, delta stock ledger, cursor-paginated orders/stock logs, and staging-gated beta logs.

- [ ] **Step 1: Write failing tests for admin product optimistic lock, delta stock, order transitions & soft delete**
Verify:
- `PUT /api/admin/products` ignores any extra `stock` key in body, increments `version`, and returns `409` on stale `version`.
- `PATCH /api/admin/variants/[id]/stock` rejects `stock + delta < 0` (`409`), updates stock atomically, and inserts `stock_movements` with `actor_id` and `reason`.
- `DELETE /api/admin/products/[id]` sets `is_active = false` and `deleted_at = now()`, preserving historical `order_items`.
- `PATCH /api/admin/orders/[id]/status` enforces `tracking_number` when `Dikirim` and `cancel_reason` + restock when `Dibatalkan`.
- `GET /api/admin/beta-logs` returns `404` if `APP_ENV === 'production'`.

- [ ] **Step 2: Run test to verify it fails**
Run: `npx vitest run tests/integration/admin-api.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement admin services and route handlers**
Keep every route guarded by `requireAdmin()`, use cursor pagination on orders and `stock_movements`, and trigger WhatsApp adapter notifications on order status changes (`Baru`, `Siap Diambil`, `Dikirim`, `Dibatalkan`) after transaction commit.

- [ ] **Step 4: Run test to verify it passes + run `/graphify` Checkpoint 1**
Run: `npx vitest run tests/integration/admin-api.test.ts`
Run `/graphify .` to build initial AST + doc knowledge graph (`graphify-out/graph.json`, `GRAPH_REPORT.md`) and verify clean separation between adapters, services, and route handlers.

- [ ] **Step 5: Commit**
```bash
git add src/lib/services/inventory.ts src/lib/services/admin-orders.ts src/app/api/admin/ tests/integration/admin-api.test.ts
git commit -m "feat: implement admin operational APIs with optimistic locking and stock ledger"
```

---

## Phase 3: Mobile-First UI/UX & Admin Console (`DESIGN.md` + `antislop-ui`)

### Task 9: App Shell, Cart Context, Storefront Catalog (`/`) & Variant/Grind Sheet

**Files:**
- Create: `src/components/cart/CartProvider.tsx`, `src/components/layout/Header.tsx`, `src/components/layout/MobileBottomNav.tsx`, `src/components/layout/StickyCartBar.tsx`
- Create: `src/components/catalog/StoreStatusBanner.tsx`, `src/components/catalog/MemberBanner.tsx`, `src/components/catalog/ProductCard.tsx`, `src/components/catalog/VariantGrindSheet.tsx`, `src/components/catalog/CatalogExplorer.tsx`
- Create: `src/app/(public)/page.tsx`
- Test: `tests/unit/cart-context.test.tsx`

- [ ] **Step 1: Write failing unit tests for `CartProvider` multi-grind & aggregate stock cap**
Verify adding `variant-1 + Biji Utuh` and `variant-1 + Giling Halus` creates 2 distinct line items, computes total remaining stock across both lines, and blocks adding beyond `variant.stock`.

- [ ] **Step 2: Run test to verify it fails**
Run: `npx vitest run tests/unit/cart-context.test.tsx`
Expected: FAIL

- [ ] **Step 3: Build Storefront UI following `DESIGN.md`**
- Server-render initial catalog in `src/app/(public)/page.tsx` (`export const dynamic = 'force-dynamic'` or short revalidation so live stock & `store_status` stay accurate).
- Implement Espresso `#3E2723` hero card with `Playfair Display` heading, `fetchpriority="high"` visual, category/roast filter chips, instant search, and `VariantGrindSheet` bottom sheet (`Escape` closable, focus return, `>= 44px` tap targets).
- Include explicit loading skeletons, filtered empty state (*"Tidak ada biji kopi yang cocok dengan filter ini"* + `"Reset Filter"`), and error retry state.

- [ ] **Step 4: Run unit test and Next.js typecheck/build**
Run: `npx vitest run tests/unit/cart-context.test.tsx && npm run typecheck`
Expected: PASS

- [ ] **Step 5: Commit**
```bash
git add src/components/layout/ src/components/catalog/ src/components/cart/CartProvider.tsx src/app/\(public\)/page.tsx tests/unit/cart-context.test.tsx
git commit -m "feat: build mobile-first storefront catalog and multi-grind variant sheet"
```

---

### Task 10: Ultra-Fast QR Menu (`/menu`), Cart (`/cart`) & Checkout (`/checkout`)

**Files:**
- Create: `src/components/catalog/QrMenuList.tsx`, `src/app/(public)/menu/page.tsx`
- Create: `src/components/cart/CartItemRow.tsx`, `src/app/(public)/cart/page.tsx`
- Create: `src/components/cart/CheckoutForm.tsx`, `src/components/cart/ShippingQuoteSummary.tsx`, `src/app/(public)/checkout/page.tsx`
- Test: `tests/unit/checkout-form.test.tsx`

- [ ] **Step 1: Write failing component test for CheckoutForm validation, WA normalization & double-submit lock**
Test empty submit focuses error summary (`role="alert"`), `onBlur` WA validation catches `0------`, changing shipping method triggers quote fetch, and clicking `"Buat Pesanan"` sets `disabled` + `aria-busy="true"` while sending one `Idempotency-Key`.

- [ ] **Step 2: Run test to verify it fails**
Run: `npx vitest run tests/unit/checkout-form.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `/menu`, `/cart`, and `/checkout`**
- `/menu`: Compact SSR category jump tabs + high-density rows (`64x64` thumb, Regular/Member price, `Habis` / `Tersedia` badge, 1-tap `VariantGrindSheet` trigger).
- `/cart`: Line items keyed by `variantId:grindProfile`, aggregate stock-aware `+/-` controls, honest empty state (*"Keranjang belanja masih kosong"* + `"Jelajahi Katalog"`).
- `/checkout`: Accessible labeled inputs, WA auto-normalization preview, live `/api/shipping/quote` summary, Turnstile container when enabled, locked submit redirecting to `/orders/[id]?token=...`.

- [ ] **Step 4: Run test to verify it passes**
Run: `npx vitest run tests/unit/checkout-form.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**
```bash
git add src/app/\(public\)/menu/ src/app/\(public\)/cart/ src/app/\(public\)/checkout/ src/components/cart/ src/components/catalog/QrMenuList.tsx tests/unit/checkout-form.test.tsx
git commit -m "feat: implement QR menu, cart view, and idempotent checkout flow"
```

---

### Task 11: Order Receipt & Payment Simulator (`/orders/[id]`) + Account Portal (`/account`)

**Files:**
- Create: `src/components/orders/OrderStepper.tsx`, `src/components/orders/PaymentCountdown.tsx`, `src/components/orders/SimulatorPanel.tsx`, `src/components/orders/OrderDetailView.tsx`
- Create: `src/app/orders/[id]/page.tsx`, `src/app/orders/lookup/page.tsx`
- Create: `src/components/account/AuthTabs.tsx`, `src/components/account/MembershipCard.tsx`, `src/components/account/MemberRequestForm.tsx`, `src/components/account/OrderHistoryList.tsx`, `src/app/account/page.tsx`
- Test: `tests/unit/order-stepper.test.tsx`

- [ ] **Step 1: Write failing unit tests for `OrderStepper` & `SimulatorPanel` visibility**
Verify stepper renders correct terminal state (`Dibatalkan` with reason, `Kedaluwarsa` with restock note), countdown formats `MM:SS` (`tabular-nums`), and `SimulatorPanel` renders ONLY when `canSimulate === true` (server-supplied prop gated by `APP_ENV !== 'production' && PAYMENT_DRIVER === 'simulator'`).

- [ ] **Step 2: Run test to verify it fails**
Run: `npx vitest run tests/unit/order-stepper.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `/orders/[id]`, `/orders/lookup`, and `/account`**
Ensure guest token access works cleanly without forcing login, `/account` explicitly explains email confirmation before login and admin approval before B2B pricing applies, and order history syncs via `GET /api/me/orders` across devices.

- [ ] **Step 4: Run test to verify it passes**
Run: `npx vitest run tests/unit/order-stepper.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**
```bash
git add src/components/orders/ src/components/account/ src/app/orders/ src/app/account/ tests/unit/order-stepper.test.tsx
git commit -m "feat: implement order tracker, staging payment simulator, and member portal"
```

---

### Task 12: Decision-First Admin Console (`/admin/*`) + Graphify Checkpoint 2

**Files:**
- Create: `src/components/layout/AdminShell.tsx`
- Create: `src/components/admin/StoreTogglePanel.tsx`, `src/components/admin/OrdersTable.tsx`, `src/components/admin/OrderTransitionModal.tsx`, `src/components/admin/ProductEditorDrawer.tsx`, `src/components/admin/StockAdjustModal.tsx`
- Create: `src/app/admin/layout.tsx`, `src/app/admin/page.tsx`, `src/app/admin/orders/page.tsx`, `src/app/admin/products/page.tsx`, `src/app/admin/stock-logs/page.tsx`, `src/app/admin/members/page.tsx`, `src/app/admin/beta-logs/page.tsx`
- Test: `tests/unit/admin-components.test.tsx`

- [ ] **Step 1: Write failing unit tests for `ProductEditorDrawer` (no stock field) & `OrderTransitionModal`**
Verify `ProductEditorDrawer` never renders an editable `stock` input, and `OrderTransitionModal` blocks submitting `Dikirim` without `tracking_number` or `Dibatalkan` without `cancel_reason`.

- [ ] **Step 2: Run test to verify it fails**
Run: `npx vitest run tests/unit/admin-components.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `AdminShell` and all 6 Admin views**
- `AdminShell`: Grouped destinations, collapsible rail (`aria-expanded`), mobile drawer sheet (`Escape` closable), hides `Beta Logs` nav item in production.
- `/admin`: Store open/close switch + actionable queues (pending orders, pending members, low-stock variants `<= 5`) + real today's total.
- `/admin/orders`, `/admin/products`, `/admin/stock-logs`, `/admin/members`, `/admin/beta-logs`: Wire directly to Phase 2 APIs with loading/empty/error states and pagination.

- [ ] **Step 4: Run tests + update `/graphify` Checkpoint 2**
Run: `npx vitest run tests/unit/admin-components.test.tsx && npm run build`
Run `/graphify . --update` to verify complete frontend-to-API-to-DB graph integrity.

- [ ] **Step 5: Commit**
```bash
git add src/components/layout/AdminShell.tsx src/components/admin/ src/app/admin/ tests/unit/admin-components.test.tsx
git commit -m "feat: implement decision-first admin console and beta notification viewer"
```

---

## Phase 4: End-to-End UAT, Antislop Gate, Docker VPS & Client Handover

### Task 13: Automated UAT E2E Suite & Antislop UI Delivery Gate

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/uat-beta.spec.ts`

- [ ] **Step 1: Write Playwright E2E tests covering PRD §9 UAT Checklist (A & B) + Antislop checks**
Automate:
- Multi-grind cart checkout (`Fijne 200g Biji Utuh` + `Fijne 200g Giling Halus`) -> stock drops by 2.
- Double-click Checkout -> 1 order created.
- Simulator `Paid` -> status `Baru` + entry visible in `/admin/beta-logs`.
- Simulator `Expired` -> status `Kedaluwarsa` + stock restored + entry visible in `/admin/stock-logs`.
- New signup stays Regular until Admin approves in `/admin/members`.
- Admin product edit vs checkout concurrency, delta stock adjust, order pagination/filter, soft delete preserving old order.
- Responsive check at `375x812` and `1440x900` (zero horizontal overflow, `>= 44px` tap targets), keyboard `Tab`/`Escape` modal close, and zero console errors.

- [ ] **Step 2: Run full Vitest + Playwright suite & `antislop-ui` Delivery Gate**
Run: `npx vitest run && npx playwright test`
Expected: All unit, integration, and E2E UAT tests PASS with zero console errors; compile full `antislop` PASS/FAIL Delivery Gate report with recorded click-through evidence.

- [ ] **Step 3: Commit**
```bash
git add playwright.config.ts tests/e2e/uat-beta.spec.ts
git commit -m "test: add Playwright E2E UAT suite and antislop verification"
```

---

### Task 14: Docker VPS Portability, Vercel Cron & Handover Documentation

**Files:**
- Create: `Dockerfile`, `docker-compose.yml`, `Caddyfile`, `vercel.json`
- Create: `docs/UAT_CHECKLIST.md`, `docs/HANDOVER.md`

- [ ] **Step 1: Create multi-stage non-root `Dockerfile`, `docker-compose.yml` (app + Caddy SSL), and `vercel.json` cron**
Ensure `Dockerfile` runs as non-root `nextjs` user, serves `.next/standalone`, and includes `HEALTHCHECK` calling `/api/health`. Configure `vercel.json` cron hitting `/api/cron/expire-orders` every 5 minutes (authenticated via `CRON_SECRET`).

- [ ] **Step 2: Write `docs/UAT_CHECKLIST.md` and `docs/HANDOVER.md`**
Cover:
- Jalur A (Vercel Pro + Custom Domain + Supabase Production + `.env` production switch).
- Jalur B (Ubuntu VPS + Docker Compose + Caddy reverse proxy + `pg_cron` / systemd timer for `/api/cron/expire-orders`).
- Complete Secret Rotation Checklist (`DATABASE_URL`, `CRON_SECRET`, `MIDTRANS_SERVER_KEY`, `WHATSAPP_API_TOKEN`, `UPSTASH_REDIS_REST_TOKEN`, `TURNSTILE_SECRET_KEY`).

- [ ] **Step 3: Verify Docker build locally**
Run: `docker build -t patawi-beta:local .` (or verify syntax if Docker daemon unavailable) and `npm run lint && npm run typecheck && npm run build`.

- [ ] **Step 4: Commit**
```bash
git add Dockerfile docker-compose.yml Caddyfile vercel.json docs/UAT_CHECKLIST.md docs/HANDOVER.md
git commit -m "docs: add Docker VPS blueprint, Vercel cron config, and client handover guide"
```
