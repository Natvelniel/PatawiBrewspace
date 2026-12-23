-- 006_handoff_security_rls.sql
-- Handoff hardening: RLS policies, courier earnings idempotency, and safe indexes.
-- Idempotent where possible. DO NOT run automatically against production without review.

begin;

-- ---------------------------------------------------------------------------
-- 1) Courier earnings: ensure one earning row per order (supports ON CONFLICT (order_id))
-- ---------------------------------------------------------------------------
create unique index if not exists courier_earnings_order_id_uidx
  on public.courier_earnings (order_id);

-- Helpful lookup indexes (idempotent)
create index if not exists courier_earnings_courier_id_created_at_idx
  on public.courier_earnings (courier_id, created_at desc);

create index if not exists orders_assigned_courier_status_idx
  on public.orders (assigned_courier_id, status, created_at desc);

create index if not exists orders_ready_for_delivery_idx
  on public.orders (ready_for_delivery, status, created_at desc)
  where fulfillment_type = 'delivery';

-- ---------------------------------------------------------------------------
-- 2) RLS: enable/ensure RLS on public tables exposed to PostgREST
--    (service_role bypasses RLS; anon/authenticated are restricted)
-- ---------------------------------------------------------------------------
alter table if exists public.user_profiles enable row level security;
alter table if exists public.categories enable row level security;
alter table if exists public.roast_levels enable row level security;
alter table if exists public.products enable row level security;
alter table if exists public.product_variants enable row level security;
alter table if exists public.store_settings enable row level security;
alter table if exists public.orders enable row level security;
alter table if exists public.order_items enable row level security;
alter table if exists public.stock_movements enable row level security;
alter table if exists public.order_status_logs enable row level security;
alter table if exists public.payment_webhook_events enable row level security;
alter table if exists public.notification_logs enable row level security;
alter table if exists public.vouchers enable row level security;
alter table if exists public.user_favorites enable row level security;
alter table if exists public.courier_earnings enable row level security;

-- ---------------------------------------------------------------------------
-- 3) Drop existing/legacy policies (from 001, 003, or prior runs of 006)
-- ---------------------------------------------------------------------------
drop policy if exists "public read categories" on public.categories;
drop policy if exists categories_select_active on public.categories;
drop policy if exists "catalog_public_read_categories" on public.categories;

drop policy if exists "public read roast_levels" on public.roast_levels;
drop policy if exists roast_levels_select_active on public.roast_levels;
drop policy if exists "catalog_public_read_roast_levels" on public.roast_levels;

drop policy if exists "public read products" on public.products;
drop policy if exists products_select_active on public.products;
drop policy if exists "catalog_public_read_products" on public.products;

drop policy if exists "public read product_variants" on public.product_variants;
drop policy if exists product_variants_select_active on public.product_variants;
drop policy if exists "catalog_public_read_product_variants" on public.product_variants;

drop policy if exists "public read store_settings" on public.store_settings;
drop policy if exists store_settings_select_public on public.store_settings;
drop policy if exists "store_settings_public_read_safe" on public.store_settings;

drop policy if exists "public read vouchers" on public.vouchers;
drop policy if exists vouchers_select_active on public.vouchers;

drop policy if exists "orders select own" on public.orders;
drop policy if exists "orders insert own" on public.orders;
drop policy if exists orders_select_own on public.orders;

drop policy if exists "order_items select own" on public.order_items;
drop policy if exists order_items_select_own on public.order_items;

drop policy if exists order_status_logs_select_own on public.order_status_logs;

drop policy if exists "user_profiles select own" on public.user_profiles;
drop policy if exists "user_profiles update own" on public.user_profiles;
drop policy if exists user_profiles_select_own on public.user_profiles;
drop policy if exists user_profiles_update_own on public.user_profiles;

drop policy if exists user_favorites_select_own on public.user_favorites;
drop policy if exists user_favorites_insert_own on public.user_favorites;
drop policy if exists user_favorites_delete_own on public.user_favorites;

drop policy if exists courier_earnings_select_own on public.courier_earnings;

-- ---------------------------------------------------------------------------
-- 4) Minimal policies (public storefront reads; owner reads; admin via service role/server)
--    NOTE: The app uses server-side postgres/service-role for admin & checkout.
--    These policies protect direct PostgREST access.
-- ---------------------------------------------------------------------------

-- Public catalog read (only active, non-deleted where applicable)
create policy "catalog_public_read_categories"
  on public.categories for select
  to anon, authenticated
  using (is_active = true);

create policy "catalog_public_read_roast_levels"
  on public.roast_levels for select
  to anon, authenticated
  using (is_active = true);

create policy "catalog_public_read_products"
  on public.products for select
  to anon, authenticated
  using (is_active = true and deleted_at is null);

create policy "catalog_public_read_product_variants"
  on public.product_variants for select
  to anon, authenticated
  using (is_active = true);

-- Store settings: allow public read of non-sensitive keys only.
-- (payment secrets must never be stored here; admin settings API uses server role.)
create policy "store_settings_public_read_safe"
  on public.store_settings for select
  to anon, authenticated
  using (key in ('store_status', 'shipping_config'));

-- Vouchers: do not expose voucher table directly to public; validation goes through server API.
-- Revoke legacy select grant from migration 003 as well as dropping its policy.
revoke all on public.vouchers from public, anon, authenticated;

-- User profiles: authenticated users can read own profile only.
-- Mutations (role, member_status, member_tier, loyalty_points, profile fields) go exclusively
-- through server APIs so client-side PostgREST calls can never escalate privileges.
revoke all on public.user_profiles from public, anon, authenticated;
grant select on public.user_profiles to authenticated;

create policy "user_profiles_select_own"
  on public.user_profiles for select
  to authenticated
  using (id = auth.uid());

-- Favorites: owner-only CRUD.
create policy "user_favorites_select_own"
  on public.user_favorites for select
  to authenticated
  using (user_id = auth.uid());

create policy "user_favorites_insert_own"
  on public.user_favorites for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "user_favorites_delete_own"
  on public.user_favorites for delete
  to authenticated
  using (user_id = auth.uid());

-- Orders: authenticated users can read their own orders only (guest orders not exposed via PostgREST).
create policy "orders_select_own"
  on public.orders for select
  to authenticated
  using (user_id = auth.uid());

create policy "order_items_select_own"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id and o.user_id = auth.uid()
    )
  );

create policy "order_status_logs_select_own"
  on public.order_status_logs for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_status_logs.order_id and o.user_id = auth.uid()
    )
  );

-- Courier earnings: courier can read own earnings only.
create policy "courier_earnings_select_own"
  on public.courier_earnings for select
  to authenticated
  using (courier_id = auth.uid());

-- No direct client writes to orders/order_items/stock_movements/payment_webhook_events/notification_logs/vouchers/courier_earnings.
-- All mutations go through server APIs using service-role/database connection.

commit;
