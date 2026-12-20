# Patawi BrewSpace Handoff (Beta)

## Scope / guardrails
- Branch: `feat/commercial-brewspace` (worktree: `.worktrees/patawi-beta`).
- Do **not** run Supabase migrations against a live/remote DB without explicit approval. Review SQL first.
- Do **not** commit/push from this handoff task unless explicitly requested.
- Parallel-work rule respected: no edits to `src/components/**`, `src/context/**`, `src/app/layout.tsx` in this backend handoff pass.

## What was fixed (backend/API/DB/asset scope)
- **Checkout / Midtrans**
  - `POST /api/orders` idempotency replay now selects full order columns (fixes null BrewSpace fields on idempotent replay).
  - Midtrans `item_details` now includes a negative `VOUCHER` line when discount applies so item sum matches `gross_amount`.
  - PPN is no longer hardcoded to 11/111. Default is `ppnAmount=0` (non-PKP). To enable, set env `STORE_PKP_ENABLED=true` and `STORE_PPN_RATE` (e.g. `0.11`); PPN is calculated on DPP (subtotal-discount) only.
  - Courier commission: only set for in-house `gosend` delivery; expedition/pickup = 0.
- **Order state / webhook / expiry**
  - Order selects normalized to include full BrewSpace columns (prevents nulls in detail/webhook/simulate flows).
  - Expire/cancel restock path restores voucher `used_count` (guarded, no negative) when an order carrying `voucher_code` is cancelled/expired.
  - Late-paid webhook safety: if provider reports `paid` but order is no longer in a holding status, the order is **not** resurrected/transitioned; an audit `order_status_logs` note `webhook:late_paid_ignored:<eventId>` is recorded (idempotent) and a warning is logged.
  - QR/tracking copy cleaned of hardcoded Jakarta/Senopati wording (uses Patawi/outlet wording).
- **Shipping**
  - Unified shipping config to support both `methods` (self_pickup/in_house/expedition) and legacy/compat `couriers` preset map (`gosend/jne_reg/jne_yes/pickup`) used by checkout UI.
  - Removed Jakarta-only hardcoded courier bypass; quotes now come from DB `store_settings.shipping_config` (with safe defaults). Pickup address falls back to configured Purwokerto address.
  - `shipping_config` validator/type updated to accept the compat `couriers` map.
- **Admin/orders/settings/vouchers**
  - `PUT /api/admin/products/[id]` implemented (fixes 405; uses same validation/service as product upsert).
  - `PATCH/PUT /api/admin/settings` both accepted (frontend compatibility).
  - Admin product update: no longer overwrites BrewSpace metadata with schema defaults when fields are not provided; returns full product row after base update.
  - Member suspend clears `approved_by`/`approved_at` (active sets them).
  - Reports: revenue/AOV based on paid, non-cancelled/expired orders; weekly window uses Jakarta day boundaries (`Asia/Jakarta`) to avoid UTC drift.
  - Voucher percent validation requires `percentValue` 1-100 for percent type; voucher delete is **soft-disable** (`is_active=false`) to preserve history.
- **Invoice resend**
  - Validates email, rate-limits (`invoice-resend:<orderId>:<ip>`), does not fake-send when provider missing; returns 503 when `RESEND_API_KEY` not configured, 502 on provider failure; logs notification with failure reason.
- **Delivery/courier ops**
  - Courier status mutation requires authenticated delivery actor, enforces assignment ownership (if assigned), requires paid + ready_for_delivery + valid state transitions; records actor in status logs.
  - Earning credit is idempotent (`ON CONFLICT (order_id) DO NOTHING`) and uses stored `courier_commission` (no hardcoded fallback). Earnings totals aggregated in SQL (not from limited recent rows).
  - Removed hardcoded courier name default.
- **Migrations/assets**
  - `supabase/migrations/005_update_patawi_pricelist_2026.sql`: fixed OR-parentheses in stock-movement seed insert; unified `shipping_config` seed/update to Purwokerto Utara + `methods` + `couriers` (no Jakarta/Senopati).
  - Added `supabase/migrations/006_handoff_security_rls.sql` (review before apply): enables RLS, adds minimal safe policies (public catalog read active rows, own-profile/orders/favorites/earnings reads), adds `courier_earnings(order_id)` unique index for idempotent credit, and supporting indexes. No direct client-write policies for sensitive tables.
  - Public cleanup: removed 70 confirmed-unreferenced hashed `public/assets/*` files (including `048b7.png`; kept `patawi-*.jpg` and assets referenced by source: `9e21e.png`, `c291c.png`, plus legacy `004` seed PNGs for historical orders).

## Env / config notes
- Required (existing): `APP_BASE_URL`, Supabase keys, `DATABASE_URL`, payment/WA/rate-limit/turnstile vars per `src/lib/config/env.ts`.
- Invoice email: `RESEND_API_KEY`, optional `INVOICE_FROM_EMAIL` (defaults to `noreply@patawicoffee.id`). Without key, resend endpoint returns 503 (by design).
- Optional PPN (non-PKP default off): `STORE_PKP_ENABLED=true`, `STORE_PPN_RATE=0.11`.

## How to verify (local)
```powershell
cd D:\Project\PatawiBrewspace\.worktrees\patawi-beta
node ./node_modules/typescript/bin/tsc --noEmit
```
(Repo has no lint script configured; `npm run -s lint` is a no-op echo.)

## Migration apply order (manual / reviewed)
1. `001_commercial_schema.sql`
2. `002_seed_commercial_data.sql`
3. `003_brewspace_commercial.sql`
4. `004_beta_customer_fields.sql`
5. `005_update_patawi_pricelist_2026.sql` (updated in this handoff)
6. `006_handoff_security_rls.sql` (new; review RLS/policies before applying)
7. `007_product_images_storage.sql` (creates public `product-images` Supabase Storage bucket with admin-only upload/update/delete policies for JPG/PNG/WebP up to 2 MB)

## Known caveats / follow-ups
- `006` RLS assumes Supabase PostgREST access patterns; server-side `postgres`/service-role flows are unaffected (service role bypasses RLS). Review policies against any direct client Supabase queries before production.
- PPN is disabled by default; confirm legal/tax requirement before enabling.
- There may be other in-progress/uncommitted frontend changes in this worktree from parallel tasks; this handoff did not modify or revert them.
- Legacy `store_settings.shipping_config` rows with old Jakarta/Senopati courier presets are normalized by migration 005 update; if a live DB already has custom values, review merge before applying.

## Security & DDoS Production Checklist
- **Re-run migration `006_handoff_security_rls.sql`**: Drops the legacy `user_profiles_update_own` RLS policy (prevents privilege escalation if `UPDATE` is ever granted to `authenticated`) and revokes direct `SELECT` on `public.vouchers` from `anon`/`authenticated`.
- **Cloudflare / Edge WAF (recommended for DDoS)**: App-level rate limiting (Upstash Redis) protects routes from brute-force and modest abuse, not volumetric L3/L4 or botnet L7 DDoS. Place Cloudflare (Proxy ON, WAF, Bot Fight Mode, Rate Limiting rules) in front of Vercel or VPS/Caddy.
- **VPS / Caddy IP header**: `Caddyfile` overwrites `X-Real-IP` with `{remote_host}`. If Cloudflare sits in front of Caddy, restrict firewall ingress to Cloudflare IP ranges and switch `header_up X-Real-IP` to `{http.request.header.CF-Connecting-IP}`.
- **Order-expiry cron frequency**: Trigger `/api/cron/expire-orders` every 5–15 minutes (via VPS cron, `pg_cron`, or external scheduler) with `Authorization: Bearer <CRON_SECRET>` so unpaid bot orders cannot lock inventory for 24 hours.
- **Supabase Auth password policy**: Set minimum password length to **8 characters** in Supabase Dashboard to match `AuthModal.tsx` and `AuthTabs.tsx`.
- **Dependency follow-up (`zod`)**: `npm audit --omit=dev` flags `zod <4.6.6` (GHSA-mrhx-c7xc-m3w5, memory exhaustion on oversized collections). Mitigated operationally by the 128 KB body size cap in `parseJsonBody()`, and scheduled as a separate major upgrade to `zod@4.6.7+`.
- **Production env guard**: `APP_ENV=production` now fails fast if `PAYMENT_DRIVER=simulator`/`midtrans_sandbox`, `MIDTRANS_IS_PRODUCTION!=true` (for `midtrans`), `RATE_LIMIT_DRIVER=memory`, `TURNSTILE_ENABLED!=true`, `CRON_SECRET < 32 chars`, or required gateway/Upstash/Turnstile keys are empty. `RESEND_API_KEY` and `INVOICE_FROM_EMAIL` are now properly returned by `validateEnvConfig`.
