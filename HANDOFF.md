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
  - Public cleanup: removed 69 confirmed-unreferenced hashed `public/assets/*` files (kept `patawi-*.jpg` and assets referenced by source: `048b7.png`, `9e21e.png`, `c291c.png`).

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

## Known caveats / follow-ups
- `006` RLS assumes Supabase PostgREST access patterns; server-side `postgres`/service-role flows are unaffected (service role bypasses RLS). Review policies against any direct client Supabase queries before production.
- PPN is disabled by default; confirm legal/tax requirement before enabling.
- There may be other in-progress/uncommitted frontend changes in this worktree from parallel tasks; this handoff did not modify or revert them.
- Legacy `store_settings.shipping_config` rows with old Jakarta/Senopati courier presets are normalized by migration 005 update; if a live DB already has custom values, review merge before applying.
