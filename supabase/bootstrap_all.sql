-- =============================================================================
-- Patawi BrewSpace — FULL DATABASE BOOTSTRAP (001 through 009)
-- =============================================================================
-- Jalankan SATU file ini sekali di Supabase SQL Editor untuk project BARU.
-- File ini menggabungkan supabase/migrations/001..009 secara berurutan:
--   001_commercial_schema.sql
--   002_seed_catalog.sql
--   003_brewspace_commercial.sql
--   004_seed_brewspace_catalog.sql
--   005_update_patawi_pricelist_2026.sql
--   006_handoff_security_rls.sql
--   007_product_images_storage.sql
--   008_production_cleanup.sql
--   009_user_addresses_and_prefs.sql
--
-- Catatan: Jika DB sudah pernah menjalankan migrasi sebagian, gunakan file
-- individual di supabase/migrations/ sesuai versi terakhir Anda.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- BEGIN SECTION: 001_commercial_schema.sql
-- -----------------------------------------------------------------------------
-- Keep internal trigger helpers out of the exposed PostgREST public schema.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated;

create table public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone_wa text,
  role text not null default 'customer' check (role in ('customer', 'admin', 'owner')),
  member_status text not null default 'none' check (member_status in ('none', 'pending', 'active', 'suspended')),
  member_tier text not null default 'regular',
  business_name text,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index user_profiles_approved_by_idx on public.user_profiles (approved_by);
create index user_profiles_member_status_idx on public.user_profiles (member_status);

create trigger user_profiles_set_updated_at
  before update on public.user_profiles
  for each row
  execute function private.set_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Hardcode customer/none so client-editable signup metadata cannot escalate roles or pricing.
  insert into public.user_profiles (id, email, full_name, role, member_status, member_tier)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    'customer',
    'none',
    'regular'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_user();

create table public.categories (
  id text primary key,
  name text not null,
  default_image_url text,
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table public.roast_levels (
  id text primary key,
  name text not null,
  default_image_url text,
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table public.products (
  id text primary key,
  category_id text references public.categories(id) on delete restrict,
  roast_id text references public.roast_levels(id) on delete restrict,
  name text not null,
  description text not null default '',
  tasting_notes text not null default '',
  image_url text not null,
  is_active boolean not null default true,
  deleted_at timestamptz,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_category_id_idx on public.products (category_id);
create index products_roast_id_idx on public.products (roast_id);
create index products_active_idx on public.products (category_id, roast_id)
  where is_active = true and deleted_at is null;

create trigger products_set_updated_at
  before update on public.products
  for each row
  execute function private.set_updated_at();

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products(id) on delete restrict,
  sku text unique not null,
  size_grams int not null check (size_grams > 0),
  weight_grams int not null check (weight_grams >= size_grams),
  price_regular int not null check (price_regular > 0),
  price_member int not null check (price_member > 0 and price_member <= price_regular),
  stock int not null default 0 check (stock >= 0),
  is_active boolean not null default true,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, size_grams)
);

create index product_variants_product_id_idx on public.product_variants (product_id);
create index product_variants_active_product_idx on public.product_variants (product_id)
  where is_active = true;

create trigger product_variants_set_updated_at
  before update on public.product_variants
  for each row
  execute function private.set_updated_at();

create table public.store_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create trigger store_settings_set_updated_at
  before update on public.store_settings
  for each row
  execute function private.set_updated_at();

create table public.orders (
  id text primary key,
  user_id uuid references auth.users(id) on delete set null,
  token_hash text not null,
  idempotency_key text unique not null,
  customer_name text not null,
  customer_wa text not null,
  shipping_method text not null,
  shipping_address text not null,
  shipping_area_code text,
  courier_name text,
  tracking_number text,
  is_member_pricing boolean not null default false,
  subtotal int not null check (subtotal > 0),
  shipping_cost int not null default 0 check (shipping_cost >= 0),
  discount_total int not null default 0 check (discount_total >= 0),
  grand_total int not null check (grand_total >= 0),
  status text not null check (
    status in (
      'Menunggu Pembayaran',
      'Baru',
      'Diproses',
      'Siap Diambil',
      'Dikirim',
      'Selesai',
      'Dibatalkan',
      'Kedaluwarsa'
    )
  ),
  payment_status text not null check (
    payment_status in ('unpaid', 'paid', 'expired', 'failed', 'refunded')
  ),
  payment_provider text,
  payment_ref text,
  payment_url text,
  expires_at timestamptz,
  paid_at timestamptz,
  note text not null default '',
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_token_hash_idx on public.orders (token_hash);
create index orders_created_at_idx on public.orders (created_at desc, id desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_user_id_idx on public.orders (user_id, created_at desc);
-- Partial index keeps expiry cron scans small as historical orders grow.
create index orders_pending_expiry_idx on public.orders (expires_at)
  where status = 'Menunggu Pembayaran';

create trigger orders_set_updated_at
  before update on public.orders
  for each row
  execute function private.set_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  product_id text not null references public.products(id) on delete restrict,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  product_name_snapshot text not null,
  size_grams_snapshot int not null check (size_grams_snapshot > 0),
  grind_profile text not null check (
    grind_profile in ('Biji Utuh', 'Giling Kasar', 'Giling Medium', 'Giling Halus')
  ),
  qty int not null check (qty between 1 and 100),
  unit_price int not null check (unit_price > 0),
  line_total int not null check (line_total > 0)
);

create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_product_id_idx on public.order_items (product_id);
create index order_items_variant_id_idx on public.order_items (variant_id);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  order_id text references public.orders(id) on delete set null,
  delta int not null,
  balance_after int not null check (balance_after >= 0),
  reason text not null check (
    reason in (
      'order_reserve',
      'order_cancel_restock',
      'order_expired_restock',
      'admin_adjust',
      'initial_stock'
    )
  ),
  note text not null default '',
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index stock_movements_variant_created_idx on public.stock_movements (variant_id, created_at desc);
create index stock_movements_order_id_idx on public.stock_movements (order_id);
create index stock_movements_actor_id_idx on public.stock_movements (actor_id);
create index stock_movements_created_at_idx on public.stock_movements (created_at desc, id desc);

create table public.order_status_logs (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  from_status text check (
    from_status is null
    or from_status in (
      'Menunggu Pembayaran',
      'Baru',
      'Diproses',
      'Siap Diambil',
      'Dikirim',
      'Selesai',
      'Dibatalkan',
      'Kedaluwarsa'
    )
  ),
  to_status text not null check (
    to_status in (
      'Menunggu Pembayaran',
      'Baru',
      'Diproses',
      'Siap Diambil',
      'Dikirim',
      'Selesai',
      'Dibatalkan',
      'Kedaluwarsa'
    )
  ),
  actor_id uuid references auth.users(id) on delete set null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index order_status_logs_order_created_idx on public.order_status_logs (order_id, created_at desc);
create index order_status_logs_actor_id_idx on public.order_status_logs (actor_id);

create table public.payment_webhook_events (
  event_id text primary key,
  order_id text references public.orders(id) on delete set null,
  provider text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

create index payment_webhook_events_order_id_idx on public.payment_webhook_events (order_id);

create table public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  order_id text references public.orders(id) on delete set null,
  channel text not null default 'whatsapp' check (channel in ('whatsapp', 'email')),
  driver text not null,
  recipient text not null,
  template_key text not null default '',
  message_body text not null,
  status text not null default 'sent' check (status in ('queued', 'sent', 'mock_preview', 'failed')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index notification_logs_order_id_idx on public.notification_logs (order_id);
create index notification_logs_created_at_idx on public.notification_logs (created_at desc, id desc);

alter table public.user_profiles enable row level security;
alter table public.categories enable row level security;
alter table public.roast_levels enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.store_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.stock_movements enable row level security;
alter table public.order_status_logs enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.notification_logs enable row level security;

-- Clear default table grants so browser roles only see explicitly allowed read surfaces.
revoke all on
  public.user_profiles,
  public.categories,
  public.roast_levels,
  public.products,
  public.product_variants,
  public.store_settings,
  public.orders,
  public.order_items,
  public.stock_movements,
  public.order_status_logs,
  public.payment_webhook_events,
  public.notification_logs
from public, anon, authenticated;

grant select on
  public.categories,
  public.roast_levels,
  public.products,
  public.product_variants,
  public.store_settings
to anon, authenticated;

grant select on
  public.user_profiles,
  public.orders,
  public.order_items
to authenticated;

create policy categories_select_active
  on public.categories
  for select
  to anon, authenticated
  using (is_active = true);

create policy roast_levels_select_active
  on public.roast_levels
  for select
  to anon, authenticated
  using (is_active = true);

create policy products_select_active
  on public.products
  for select
  to anon, authenticated
  using (is_active = true and deleted_at is null);

create policy product_variants_select_active
  on public.product_variants
  for select
  to anon, authenticated
  using (
    is_active = true
    and exists (
      select 1
      from public.products p
      where p.id = product_variants.product_id
        and p.is_active = true
        and p.deleted_at is null
    )
  );

create policy store_settings_select_public
  on public.store_settings
  for select
  to anon, authenticated
  using (true);

create policy user_profiles_select_own
  on public.user_profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy orders_select_own
  on public.orders
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy order_items_select_own
  on public.order_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.orders o
      where o.id = order_items.order_id
        and o.user_id = (select auth.uid())
    )
  );
-- Internal audit and webhook tables keep RLS enabled with zero policies and zero grants.
-- END SECTION: 001_commercial_schema.sql

-- -----------------------------------------------------------------------------
-- BEGIN SECTION: 002_seed_catalog.sql
-- -----------------------------------------------------------------------------
insert into public.categories (id, name, default_image_url, sort_order, is_active)
values
  ('arabica', 'Arabica', '/img/fijne.svg', 1, true),
  ('robusta', 'Robusta', '/img/robusta.svg', 2, true),
  ('blend', 'House Blend', '/img/mazzel.svg', 3, true)
on conflict (id) do update
set
  name = excluded.name,
  default_image_url = excluded.default_image_url,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

insert into public.roast_levels (id, name, default_image_url, sort_order, is_active)
values
  ('light', 'Light', '/img/placeholder-bean.svg', 1, true),
  ('medium', 'Medium', '/img/placeholder-bean.svg', 2, true),
  ('dark', 'Dark', '/img/placeholder-bean.svg', 3, true)
on conflict (id) do update
set
  name = excluded.name,
  default_image_url = excluded.default_image_url,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

insert into public.products (
  id, category_id, roast_id, name, description, tasting_notes, image_url, is_active
)
values
  (
    'fijne-arabica',
    'arabica',
    'medium',
    'Fijne Arabica',
    'Single origin Jawa Tengah sangrai medium untuk filter dan espresso harian.',
    'Karamel manis, aprikot, cokelat susu, aftertaste bersih',
    '/img/fijne.svg',
    true
  ),
  (
    'mazzel-blend',
    'blend',
    'dark',
    'Mazzel Blend',
    'House blend andalan Patawi untuk espresso susu, kopi susu gula aren, dan tubruk.',
    'Cokelat hitam, gula aren, kacang panggang, body tebal',
    '/img/mazzel.svg',
    true
  ),
  (
    'robusta-banyumas',
    'robusta',
    'dark',
    'Robusta Banyumas',
    'Fine robusta petik merah dari lereng Slamet Banyumas dengan crema padat.',
    'Kakao pahit, rempah hangat, aroma nutty, crema tebal',
    '/img/robusta.svg',
    true
  ),
  (
    'gayo-natural',
    'arabica',
    'light',
    'Gayo Natural',
    'Arabika Aceh Gayo proses natural sangrai light untuk seduhan manual V60 dan Kalita.',
    'Beri merah, nangka matang, madu hutan, keasaman cerah',
    '/img/placeholder-bean.svg',
    true
  ),
  (
    'espresso-house-blend',
    'blend',
    'medium',
    'Espresso House Blend',
    'Racikan komersial kedai 70% Arabica dan 30% Robusta Banyumas untuk mesin espresso.',
    'Hazelnut, karamel bakar, cokelat pekat, seimbang dengan susu',
    '/img/placeholder-bean.svg',
    true
  )
on conflict (id) do update
set
  category_id = excluded.category_id,
  roast_id = excluded.roast_id,
  name = excluded.name,
  description = excluded.description,
  tasting_notes = excluded.tasting_notes,
  image_url = excluded.image_url,
  is_active = excluded.is_active;

-- Preserve live stock on re-run; only seed initial variants that do not exist yet.
insert into public.product_variants (
  id, product_id, sku, size_grams, weight_grams, price_regular, price_member, stock, is_active
)
values
  ('11111111-1111-4111-8111-000000000001', 'fijne-arabica', 'PTW-FIJ-200', 200, 240, 85000, 72000, 20, true),
  ('11111111-1111-4111-8111-000000000002', 'fijne-arabica', 'PTW-FIJ-500', 500, 560, 195000, 165000, 14, true),
  ('11111111-1111-4111-8111-000000000003', 'fijne-arabica', 'PTW-FIJ-1000', 1000, 1100, 360000, 305000, 10, true),
  ('11111111-1111-4111-8111-000000000004', 'mazzel-blend', 'PTW-MAZ-200', 200, 240, 78000, 66000, 3, true),
  ('11111111-1111-4111-8111-000000000005', 'mazzel-blend', 'PTW-MAZ-500', 500, 560, 180000, 152000, 12, true),
  ('11111111-1111-4111-8111-000000000006', 'mazzel-blend', 'PTW-MAZ-1000', 1000, 1100, 330000, 280000, 8, true),
  ('11111111-1111-4111-8111-000000000007', 'robusta-banyumas', 'PTW-ROB-200', 200, 240, 65000, 55000, 24, true),
  ('11111111-1111-4111-8111-000000000008', 'robusta-banyumas', 'PTW-ROB-500', 500, 560, 145000, 122000, 16, true),
  ('11111111-1111-4111-8111-000000000009', 'robusta-banyumas', 'PTW-ROB-1000', 1000, 1100, 265000, 225000, 12, true),
  ('11111111-1111-4111-8111-000000000010', 'gayo-natural', 'PTW-GAY-200', 200, 240, 95000, 81000, 15, true),
  ('11111111-1111-4111-8111-000000000011', 'gayo-natural', 'PTW-GAY-500', 500, 560, 220000, 188000, 10, true),
  ('11111111-1111-4111-8111-000000000012', 'gayo-natural', 'PTW-GAY-1000', 1000, 1100, 410000, 350000, 6, true),
  ('11111111-1111-4111-8111-000000000013', 'espresso-house-blend', 'PTW-ESP-500', 500, 560, 175000, 148000, 18, true),
  ('11111111-1111-4111-8111-000000000014', 'espresso-house-blend', 'PTW-ESP-1000', 1000, 1100, 325000, 275000, 15, true)
on conflict (sku) do nothing;

insert into public.stock_movements (variant_id, delta, balance_after, reason, note)
select
  pv.id,
  pv.stock,
  pv.stock,
  'initial_stock',
  'Stok awal seed katalog 14 varian Patawi'
from public.product_variants pv
where pv.sku like 'PTW-%'
  and not exists (
    select 1
    from public.stock_movements sm
    where sm.variant_id = pv.id
      and sm.reason = 'initial_stock'
  );

insert into public.store_settings (key, value)
values
  (
    'store_status',
    '{"is_open": true, "closed_message": "Roastery sedang tutup sementara untuk proses sangrai. Pesanan akan dibuka kembali segera."}'::jsonb
  ),
  (
    'shipping_config',
    '{"origin_city": "Purwokerto Utara, Banyumas", "methods": {"self_pickup": {"enabled": true, "label": "Self Pick-up di Roastery", "flat_fee": 0, "address": "Jl. HR Bunyamin, Purwokerto Utara, Banyumas"}, "in_house": {"enabled": true, "label": "Kurir In-House Purwokerto", "flat_fee": 10000, "areas": ["53111", "53112", "53113", "53114", "53115", "53116", "purwokerto"]}, "expedition": {"enabled": true, "label": "Ekspedisi (JNE / J&T / SiCepat)", "base_per_kg": 12000, "area_rates_per_kg": {"banyumas": 10000, "jateng": 14000, "jawa": 18000, "luar_jawa": 32000}}}}'::jsonb
  ),
  (
    'payment_config',
    '{"allow_cod_pickup": true, "payment_expiry_minutes": 30}'::jsonb
  )
on conflict (key) do nothing;
-- END SECTION: 002_seed_catalog.sql

-- -----------------------------------------------------------------------------
-- BEGIN SECTION: 003_brewspace_commercial.sql
-- -----------------------------------------------------------------------------
-- Commercial BrewSpace additive schema migration (preserving 001_commercial_schema compatibility).

-- 1. Expand user_profiles for Courier DO role, loyalty points, avatar, and fleet metadata.
do $$
declare
  v_constraint_name text;
begin
  select c.conname into v_constraint_name
  from pg_constraint c
  join pg_class t on c.conrelid = t.oid
  join pg_namespace n on t.relnamespace = n.oid
  where n.nspname = 'public'
    and t.relname = 'user_profiles'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) like '%role%';

  if v_constraint_name is not null then
    execute format('alter table public.user_profiles drop constraint %I', v_constraint_name);
  end if;
end $$;

alter table public.user_profiles
  add constraint user_profiles_role_check
  check (role in ('customer', 'admin', 'owner', 'delivery'));

alter table public.user_profiles
  add column if not exists loyalty_points int not null default 0 check (loyalty_points >= 0),
  add column if not exists avatar_url text,
  add column if not exists courier_vehicle text,
  add column if not exists courier_plate text,
  add column if not exists courier_status text not null default 'available'
    check (courier_status in ('available', 'busy', 'offline'));

-- 2. Enrich products with specialty coffee tasting, origin, altitude, and brew metadata.
alter table public.products
  add column if not exists subtitle text not null default '',
  add column if not exists region text not null default '',
  add column if not exists altitude text not null default '',
  add column if not exists process text not null default 'Washed',
  add column if not exists flavor_notes text[] not null default '{}',
  add column if not exists acidity_score text not null default 'Medium',
  add column if not exists body_score text not null default 'Medium',
  add column if not exists sweetness_score text not null default 'Sedang',
  add column if not exists cupping_score numeric(4,1) not null default 85.0,
  add column if not exists roast_date_label text not null default 'Sangrai: Fresh Batch',
  add column if not exists rating numeric(2,1) not null default 4.8,
  add column if not exists badge_tag text,
  add column if not exists brew_methods text[] not null default '{}';

-- 3. Vouchers table for server-validated discounts & Admin promo CRUD.
create table if not exists public.vouchers (
  code text primary key,
  discount_type text not null default 'nominal' check (discount_type in ('nominal', 'percent')),
  discount_amount int not null default 0 check (discount_amount >= 0),
  percent_value int check (percent_value is null or percent_value between 1 and 100),
  min_spend int not null default 0 check (min_spend >= 0),
  description text not null default '',
  max_uses int check (max_uses is null or max_uses > 0),
  used_count int not null default 0 check (used_count >= 0),
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists vouchers_set_updated_at on public.vouchers;
create trigger vouchers_set_updated_at
  before update on public.vouchers
  for each row
  execute function private.set_updated_at();

alter table public.vouchers enable row level security;
revoke all on public.vouchers from public, anon, authenticated;
grant select on public.vouchers to anon, authenticated;

drop policy if exists vouchers_select_active on public.vouchers;
create policy vouchers_select_active
  on public.vouchers
  for select
  to anon, authenticated
  using (is_active = true);

-- 4. User favorites table (authenticated users manage only their own rows).
create table if not exists public.user_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create index if not exists user_favorites_product_id_idx on public.user_favorites (product_id);

alter table public.user_favorites enable row level security;
revoke all on public.user_favorites from public, anon, authenticated;
grant select, insert, delete on public.user_favorites to authenticated;

drop policy if exists user_favorites_select_own on public.user_favorites;
create policy user_favorites_select_own
  on public.user_favorites
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists user_favorites_insert_own on public.user_favorites;
create policy user_favorites_insert_own
  on public.user_favorites
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists user_favorites_delete_own on public.user_favorites;
create policy user_favorites_delete_own
  on public.user_favorites
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 5. Expand orders for fulfillment, guest checkout, vouchers, Admin Handover Gate, and Courier DO lifecycle.
alter table public.orders
  add column if not exists fulfillment_type text not null default 'delivery'
    check (fulfillment_type in ('delivery', 'pickup')),
  add column if not exists courier_service text not null default 'gosend',
  add column if not exists customer_email text not null default '',
  add column if not exists destination_city text,
  add column if not exists postal_code text,
  add column if not exists is_guest boolean not null default false,
  add column if not exists voucher_code text references public.vouchers(code) on delete set null,
  add column if not exists ready_for_delivery boolean not null default false,
  add column if not exists handed_over_at timestamptz,
  add column if not exists picked_up_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists assigned_courier_id uuid references auth.users(id) on delete set null,
  add column if not exists pickup_pin text,
  add column if not exists ppn_amount int not null default 0 check (ppn_amount >= 0),
  add column if not exists courier_commission int not null default 0 check (courier_commission >= 0),
  add column if not exists qr_string text;

create index if not exists orders_delivery_queue_idx
  on public.orders (ready_for_delivery, created_at desc)
  where fulfillment_type = 'delivery';

create index if not exists orders_assigned_courier_idx
  on public.orders (assigned_courier_id, created_at desc);

-- 6. Courier earnings ledger for Courier DO performance & payout tracking.
create table if not exists public.courier_earnings (
  id uuid primary key default gen_random_uuid(),
  courier_id uuid not null references auth.users(id) on delete cascade,
  order_id text unique not null references public.orders(id) on delete cascade,
  amount int not null check (amount >= 0),
  status text not null default 'credited' check (status in ('credited', 'paid_out')),
  created_at timestamptz not null default now()
);

create index if not exists courier_earnings_courier_created_idx
  on public.courier_earnings (courier_id, created_at desc);

alter table public.courier_earnings enable row level security;
revoke all on public.courier_earnings from public, anon, authenticated;
grant select on public.courier_earnings to authenticated;

drop policy if exists courier_earnings_select_own on public.courier_earnings;
create policy courier_earnings_select_own
  on public.courier_earnings
  for select
  to authenticated
  using ((select auth.uid()) = courier_id);
-- END SECTION: 003_brewspace_commercial.sql

-- -----------------------------------------------------------------------------
-- BEGIN SECTION: 004_seed_brewspace_catalog.sql
-- -----------------------------------------------------------------------------
-- Seed client-approved Patawi BrewSpace specialty catalog, 200g/500g/1kg variants, and promo vouchers.

-- Ensure brew-method categories and roast levels match the approved MVP filters.
insert into public.categories (id, name, default_image_url, sort_order, is_active)
values
  ('single-origin', 'Single Origin', '/assets/da276.png', 1, true),
  ('espresso', 'Espresso', '/assets/52eb7.png', 2, true),
  ('filter-roast', 'Filter Roast', '/assets/af684.png', 3, true),
  ('cold-brew', 'Cold Brew', '/assets/178db.png', 4, true)
on conflict (id) do update
set
  name = excluded.name,
  default_image_url = excluded.default_image_url,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

-- Hide legacy template categories while preserving FK integrity for existing rows.
update public.categories
set is_active = false
where id in ('arabica', 'robusta', 'blend');

insert into public.roast_levels (id, name, default_image_url, sort_order, is_active)
values
  ('light', 'Light', '/assets/178db.png', 1, true),
  ('light-med', 'Light-Med', '/assets/da276.png', 2, true),
  ('medium', 'Medium', '/assets/af684.png', 3, true),
  ('medium-dark', 'Medium-Dark', '/assets/52eb7.png', 4, true)
on conflict (id) do update
set
  name = excluded.name,
  default_image_url = excluded.default_image_url,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

update public.roast_levels
set is_active = false
where id = 'dark';

-- Hide earlier placeholder products while preserving order history FK references.
update public.products
set is_active = false
where id in ('fijne-arabica', 'mazzel-blend', 'robusta-banyumas', 'gayo-natural', 'espresso-house-blend');

-- Upsert the 5 client-approved specialty coffee products from Patawi-BrewSpace MVP.
insert into public.products (
  id, category_id, roast_id, name, subtitle, region, altitude, process,
  flavor_notes, acidity_score, body_score, sweetness_score, cupping_score,
  roast_date_label, rating, badge_tag, brew_methods,
  tasting_notes, description, image_url, is_active
)
values
  (
    'ptw-aceh-gayo-1',
    'single-origin',
    'light-med',
    'Aceh Gayo Pantan Musara',
    'Beans 1',
    'ACEH TENGAH',
    '1.500 MDPL',
    'Anaerobic',
    array['Dark Berry', 'Winey', 'Caramel'],
    'Medium',
    'Bold',
    'Tinggi',
    86.5,
    'Sangrai: 2 Hari Lalu',
    4.9,
    'Fresh Roast',
    array['Single Origin', 'Filter Roast', 'Cold Brew'],
    'Dark Berry, Winey, Caramel',
    'Biji kopi arabika single origin dari ketinggian 1.500 MDPL Pantan Musara, Aceh Tengah. Diproses secara Anaerobic fermentation menghasilkan keasaman winey yang kompleks dan aftertaste karamel yang tebal.',
    '/assets/da276.png',
    true
  ),
  (
    'ptw-toraja-sapan-2',
    'single-origin',
    'medium',
    'Toraja Sapan Washed',
    'Beans 2',
    'SULAWESI SELATAN',
    '1.800 MDPL',
    'Washed',
    array['Herbal', 'Brown Sugar', 'Citrus'],
    'Sedang',
    'Medium-Full',
    'Tinggi',
    85.0,
    'Sangrai: 3 Hari Lalu',
    4.8,
    'Stok 14',
    array['Single Origin', 'Filter Roast'],
    'Herbal, Brown Sugar, Citrus',
    'Tumbuh di pegunungan tinggi Tana Toraja pada ketinggian 1.800 MDPL. Proses Washed klasik menonjolkan aroma herbal segar, sentuhan citrus buah tropis, dan rasa manis gula aren alami.',
    '/assets/af684.png',
    true
  ),
  (
    'ptw-bali-kintamani-3',
    'single-origin',
    'light',
    'Bali Kintamani Anaerobic Honey',
    'Beans 3',
    'BANGLI, BALI',
    '1.400 MDPL',
    'Anaerobic Honey',
    array['Marmalade', 'Floral', 'Honey'],
    'Cerah',
    'Medium',
    'Sangat Tinggi',
    87.0,
    'Sangrai: Kemarin',
    5.0,
    'Pilihan Barista',
    array['Single Origin', 'Filter Roast', 'Cold Brew'],
    'Marmalade, Floral, Honey',
    'Dipanen dari dataran tinggi lereng Gunung Batur, Kintamani. Proses Anaerobic Honey memberikan notes marmalade jeruk yang cerah berpadu dengan keharuman bunga melati dan manis madu hutan.',
    '/assets/178db.png',
    true
  ),
  (
    'ptw-house-blend-4',
    'espresso',
    'medium-dark',
    'Patawi Signature House Blend 70:30',
    'Beans 4',
    'BLEND 70:30',
    '1.200 - 1.500 MDPL',
    'House Blend',
    array['Dark Choco', 'Almond', 'Nutty'],
    'Rendah',
    'Heavy / Bold',
    'Sedang',
    84.5,
    'Sangrai: Fresh Batch',
    4.7,
    'House Blend',
    array['Espresso', 'Cold Brew'],
    'Dark Choco, Almond, Nutty',
    'Kombinasi 70% Arabika Gayo & Toraja dengan 30% Robusta Dampit premium. Dirancang khusus untuk penikmat espresso dan susu dengan body mantap dan aftertaste cokelat hitam pekat.',
    '/assets/52eb7.png',
    true
  ),
  (
    'ptw-flores-bajawa-5',
    'single-origin',
    'medium',
    'Flores Bajawa Ngada',
    'Beans 5',
    'FLORES, NTT',
    '1.600 MDPL',
    'Washed',
    array['Caramel', 'Chocolate', 'Sweet Citrus'],
    'Medium-Low',
    'Smooth',
    'Tinggi',
    85.5,
    'Sangrai: 3 Hari Lalu',
    4.8,
    'Fresh Roast',
    array['Single Origin', 'Filter Roast', 'Cold Brew'],
    'Caramel, Chocolate, Sweet Citrus',
    'Biji kopi dari dataran tinggi Ngada, Flores. Memiliki karakter rasa cokelat karamel yang legit dengan tingkat keasaman lembut yang sangat nyaman dinikmati setiap hari.',
    '/assets/4cfdc.png',
    true
  )
on conflict (id) do update
set
  category_id = excluded.category_id,
  roast_id = excluded.roast_id,
  name = excluded.name,
  subtitle = excluded.subtitle,
  region = excluded.region,
  altitude = excluded.altitude,
  process = excluded.process,
  flavor_notes = excluded.flavor_notes,
  acidity_score = excluded.acidity_score,
  body_score = excluded.body_score,
  sweetness_score = excluded.sweetness_score,
  cupping_score = excluded.cupping_score,
  roast_date_label = excluded.roast_date_label,
  rating = excluded.rating,
  badge_tag = excluded.badge_tag,
  brew_methods = excluded.brew_methods,
  tasting_notes = excluded.tasting_notes,
  description = excluded.description,
  image_url = excluded.image_url,
  is_active = excluded.is_active,
  deleted_at = null;

-- Seed 200g, 500g (-8% bulk), and 1kg (-20% bulk) variants per specialty product.
insert into public.product_variants (
  id, product_id, sku, size_grams, weight_grams, price_regular, price_member, stock, is_active
)
values
  -- Aceh Gayo Pantan Musara (base 95.000, stock 24 kg eq)
  ('22222222-2222-4222-8222-000000000101', 'ptw-aceh-gayo-1', 'PTW-AGP-200', 200, 240, 95000, 85500, 40, true),
  ('22222222-2222-4222-8222-000000000102', 'ptw-aceh-gayo-1', 'PTW-AGP-500', 500, 560, 218500, 196650, 16, true),
  ('22222222-2222-4222-8222-000000000103', 'ptw-aceh-gayo-1', 'PTW-AGP-1000', 1000, 1100, 380000, 342000, 8, true),
  -- Toraja Sapan Washed (base 88.000, stock 14 kg eq)
  ('22222222-2222-4222-8222-000000000201', 'ptw-toraja-sapan-2', 'PTW-TSW-200', 200, 240, 88000, 79200, 25, true),
  ('22222222-2222-4222-8222-000000000202', 'ptw-toraja-sapan-2', 'PTW-TSW-500', 500, 560, 202400, 182160, 10, true),
  ('22222222-2222-4222-8222-000000000203', 'ptw-toraja-sapan-2', 'PTW-TSW-1000', 1000, 1100, 352000, 316800, 4, true),
  -- Bali Kintamani Anaerobic Honey (base 110.000, stock 18 kg eq)
  ('22222222-2222-4222-8222-000000000301', 'ptw-bali-kintamani-3', 'PTW-BKA-200', 200, 240, 110000, 99000, 30, true),
  ('22222222-2222-4222-8222-000000000302', 'ptw-bali-kintamani-3', 'PTW-BKA-500', 500, 560, 253000, 227700, 12, true),
  ('22222222-2222-4222-8222-000000000303', 'ptw-bali-kintamani-3', 'PTW-BKA-1000', 1000, 1100, 440000, 396000, 6, true),
  -- Patawi Signature House Blend 70:30 (base 75.000, stock 35 kg eq)
  ('22222222-2222-4222-8222-000000000401', 'ptw-house-blend-4', 'PTW-SHB-200', 200, 240, 75000, 67500, 50, true),
  ('22222222-2222-4222-8222-000000000402', 'ptw-house-blend-4', 'PTW-SHB-500', 500, 560, 172500, 155250, 24, true),
  ('22222222-2222-4222-8222-000000000403', 'ptw-house-blend-4', 'PTW-SHB-1000', 1000, 1100, 300000, 270000, 13, true),
  -- Flores Bajawa Ngada (base 92.000, stock 20 kg eq)
  ('22222222-2222-4222-8222-000000000501', 'ptw-flores-bajawa-5', 'PTW-FBN-200', 200, 240, 92000, 82800, 30, true),
  ('22222222-2222-4222-8222-000000000502', 'ptw-flores-bajawa-5', 'PTW-FBN-500', 500, 560, 211600, 190440, 14, true),
  ('22222222-2222-4222-8222-000000000503', 'ptw-flores-bajawa-5', 'PTW-FBN-1000', 1000, 1100, 368000, 331200, 7, true)
on conflict (sku) do nothing;

insert into public.stock_movements (variant_id, delta, balance_after, reason, note)
select
  pv.id,
  pv.stock,
  pv.stock,
  'initial_stock',
  'Stok awal katalog komersial Patawi BrewSpace'
from public.product_variants pv
where pv.product_id like 'ptw-%'
  and not exists (
    select 1
    from public.stock_movements sm
    where sm.variant_id = pv.id
      and sm.reason = 'initial_stock'
  );

-- Seed client-approved promo vouchers.
insert into public.vouchers (
  code, discount_type, discount_amount, percent_value, min_spend, description, is_active
)
values
  (
    'PATAWIFRESH',
    'nominal',
    20000,
    null,
    80000,
    'Diskon Rp 20.000 untuk batch sangrai baru',
    true
  ),
  (
    'BEANS20',
    'nominal',
    15000,
    null,
    50000,
    'Diskon Rp 15.000 Beans Promo',
    true
  ),
  (
    'SENOPATI10',
    'nominal',
    10000,
    null,
    60000,
    'Diskon Rp 10.000 Pelanggan Flagship',
    true
  )
on conflict (code) do update
set
  discount_type = excluded.discount_type,
  discount_amount = excluded.discount_amount,
  percent_value = excluded.percent_value,
  min_spend = excluded.min_spend,
  description = excluded.description,
  is_active = excluded.is_active;

-- Update shipping config to Senopati Roastery fixed rates matching MVP.
insert into public.store_settings (key, value)
values (
  'shipping_config',
  '{"origin_city": "Senopati, Jakarta Selatan", "methods": {"gosend": {"enabled": true, "label": "GoSend Instant (Jakarta)", "flat_fee": 15000, "eta": "Kilat 25-40 Menit"}, "jne_reg": {"enabled": true, "label": "JNE Regular / SiCepat", "flat_fee": 22000, "eta": "2-3 Hari Se-Indonesia"}, "jne_yes": {"enabled": true, "label": "JNE YES (Next Day)", "flat_fee": 35000, "eta": "Besok Sampai"}, "pickup": {"enabled": true, "label": "Pick Up di Outlet Senopati", "flat_fee": 0, "address": "Jl. Senopati No. 42, Kebayoran Baru, Jakarta Selatan", "hours": "Buka sampai 22:00 WIB"}}}'::jsonb
)
on conflict (key) do update
set value = excluded.value;
-- END SECTION: 004_seed_brewspace_catalog.sql

-- -----------------------------------------------------------------------------
-- BEGIN SECTION: 005_update_patawi_pricelist_2026.sql
-- -----------------------------------------------------------------------------
-- Update Patawi BrewSpace catalog to official Pricelist Januari 2026.
-- Idempotent: safe to re-run. Preserves FK integrity (deactivates old rows, upserts new ones).

begin;

-- 1) Categories: upsert the 3 official categories, deactivate legacy demo categories.
insert into public.categories (id, name, default_image_url, sort_order, is_active)
values
  ('premium-espresso', 'Premium Espresso Blend', '/assets/patawi-fijne-dag.jpg', 1, true),
  ('komersial-espresso', 'Komersial Espresso Blend', '/assets/patawi-mazzel-dragger.jpg', 2, true),
  ('robusta', 'Robusta', '/assets/patawi-robusta.jpg', 3, true)
on conflict (id) do update
set
  name = excluded.name,
  default_image_url = excluded.default_image_url,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

-- Hide legacy template/demo categories while preserving FK integrity for existing rows.
update public.categories
set is_active = false
where id in ('single-origin', 'espresso', 'filter-roast', 'cold-brew', 'arabica', 'blend');

-- 2) Roast levels: ensure medium and medium-dark exist and are active.
insert into public.roast_levels (id, name, default_image_url, sort_order, is_active)
values
  ('medium', 'Medium', '/assets/patawi-fijne-dag.jpg', 3, true),
  ('medium-dark', 'Medium-Dark', '/assets/patawi-mazzel-dragger.jpg', 4, true)
on conflict (id) do update
set
  name = excluded.name,
  default_image_url = excluded.default_image_url,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

-- 3) Deactivate old demo/placeholder products while preserving order history FK references.
update public.products
set is_active = false
where id in (
  'ptw-aceh-gayo-1',
  'ptw-toraja-sapan-2',
  'ptw-bali-kintamani-3',
  'ptw-house-blend-4',
  'ptw-flores-bajawa-5',
  'fijne-arabica',
  'mazzel-blend',
  'robusta-banyumas',
  'gayo-natural',
  'espresso-house-blend'
);

-- 4) Upsert 14 official products (Patawi Pricelist Januari 2026).
insert into public.products (
  id, category_id, roast_id, name, subtitle, region, altitude, process,
  flavor_notes, acidity_score, body_score, sweetness_score, cupping_score,
  roast_date_label, rating, badge_tag, brew_methods,
  tasting_notes, description, image_url, is_active
)
values
  -- Premium Espresso Blend (Fijne Dag) - Medium roast
  (
    'ptw-fijne-dag-25-75',
    'premium-espresso',
    'medium',
    'FIJNE DAG 25/75',
    '25% Arabika / 75% Robusta',
    'BLEND INDONESIA',
    '900 - 1.400 MDPL',
    'House Blend',
    array['Dark Cocoa', 'Roasted Nut', 'Bold'],
    'Rendah',
    'Bold',
    'Sedang',
    82.0,
    'Sangrai: Fresh Batch',
    4.7,
    'Premium Blend',
    array['Premium Espresso Blend', 'Espresso'],
    'Dark Cocoa, Roasted Nut, Bold',
    'Racikan espresso premium dengan komposisi 25% arabika dan 75% robusta pilihan. Body tebal, crema pekat, dan rasa cokelat panggang yang mantap untuk kopi susu harian maupun espresso shot.',
    '/assets/patawi-fijne-dag.jpg',
    true
  ),
  (
    'ptw-fijne-dag-46',
    'premium-espresso',
    'medium',
    'FIJNE DAG 46',
    '40% Arabika / 60% Robusta',
    'BLEND INDONESIA',
    '1.000 - 1.400 MDPL',
    'House Blend',
    array['Milk Chocolate', 'Nutty', 'Caramel'],
    'Rendah-Sedang',
    'Bold',
    'Sedang',
    83.0,
    'Sangrai: Fresh Batch',
    4.8,
    'Best Seller',
    array['Premium Espresso Blend', 'Espresso'],
    'Milk Chocolate, Nutty, Caramel',
    'Blend seimbang 40% arabika dan 60% robusta untuk karakter espresso yang bulat. Menampilkan cokelat susu, kacang panggang, dan karamel manis yang tetap kuat saat dicampur susu.',
    '/assets/patawi-fijne-dag.jpg',
    true
  ),
  (
    'ptw-fijne-dag-55',
    'premium-espresso',
    'medium',
    'FIJNE DAG 55',
    '50% Arabika / 50% Robusta',
    'BLEND INDONESIA',
    '1.100 - 1.500 MDPL',
    'House Blend',
    array['Chocolate', 'Brown Sugar', 'Balanced'],
    'Sedang',
    'Medium-Bold',
    'Sedang-Tinggi',
    84.0,
    'Sangrai: Fresh Batch',
    4.8,
    'Balanced Blend',
    array['Premium Espresso Blend', 'Espresso'],
    'Chocolate, Brown Sugar, Balanced',
    'Perpaduan 50/50 arabika dan robusta yang dirancang untuk rasa seimbang. Cokelat, gula aren, dan body bersih menjadikannya pilihan aman untuk menu espresso dan kopi susu.',
    '/assets/patawi-fijne-dag.jpg',
    true
  ),
  (
    'ptw-fijne-dag-64',
    'premium-espresso',
    'medium',
    'FIJNE DAG 64',
    '60% Arabika / 40% Robusta',
    'BLEND INDONESIA',
    '1.200 - 1.500 MDPL',
    'House Blend',
    array['Caramel', 'Cocoa', 'Smooth'],
    'Sedang',
    'Medium',
    'Tinggi',
    84.5,
    'Sangrai: Fresh Batch',
    4.8,
    'Smooth Blend',
    array['Premium Espresso Blend', 'Espresso'],
    'Caramel, Cocoa, Smooth',
    'Blend 60% arabika dan 40% robusta dengan profil lebih halus dan manis. Karamel dan cocoa hadir rapi, cocok untuk espresso yang lembut maupun cappuccino.',
    '/assets/patawi-fijne-dag.jpg',
    true
  ),
  (
    'ptw-fijne-dag-73',
    'premium-espresso',
    'medium',
    'FIJNE DAG 73',
    '70% Arabika / 30% Robusta',
    'BLEND INDONESIA',
    '1.200 - 1.600 MDPL',
    'House Blend',
    array['Brown Sugar', 'Cocoa', 'Clean Finish'],
    'Sedang',
    'Medium',
    'Tinggi',
    85.0,
    'Sangrai: Fresh Batch',
    4.9,
    'Barista Pick',
    array['Premium Espresso Blend', 'Espresso'],
    'Brown Sugar, Cocoa, Clean Finish',
    'Komposisi 70% arabika dan 30% robusta menghadirkan espresso yang lebih aromatik dengan aftertaste bersih. Manis gula aren dan cocoa tetap hadir tanpa pahit berlebih.',
    '/assets/patawi-fijne-dag.jpg',
    true
  ),
  (
    'ptw-fijne-dag-100',
    'premium-espresso',
    'medium',
    'FIJNE DAG 100',
    '100% Arabika',
    'BLEND ARABIKA INDONESIA',
    '1.300 - 1.700 MDPL',
    'House Blend',
    array['Floral', 'Caramel', 'Clean Sweet'],
    'Medium-Cerah',
    'Medium',
    'Tinggi',
    86.0,
    'Sangrai: Fresh Batch',
    4.9,
    '100% Arabika',
    array['Premium Espresso Blend', 'Espresso'],
    'Floral, Caramel, Clean Sweet',
    'Blend 100% arabika untuk penikmat espresso dengan karakter bersih dan aromatik. Notes floral lembut, karamel, dan manis yang rapi cocok untuk espresso maupun manual brew.',
    '/assets/patawi-fijne-dag.jpg',
    true
  ),

  -- Komersial Espresso Blend (MazzeL Dragger) - Medium-Dark roast
  (
    'ptw-mazzel-dragger-25-75',
    'komersial-espresso',
    'medium-dark',
    'MAZZEL DRAGGER 25/75',
    '25% Arabika / 75% Robusta',
    'BLEND INDONESIA',
    '800 - 1.200 MDPL',
    'Commercial Blend',
    array['Dark Choco', 'Smoky', 'Extra Bold'],
    'Rendah',
    'Heavy',
    'Rendah-Sedang',
    80.0,
    'Sangrai: Fresh Batch',
    4.6,
    'Komersial',
    array['Komersial Espresso Blend', 'Espresso'],
    'Dark Choco, Smoky, Extra Bold',
    'Blend komersial 25% arabika dan 75% robusta dengan body sangat tebal dan crema kuat. Cocok untuk kebutuhan kedai dengan volume tinggi dan profil rasa bold yang konsisten.',
    '/assets/patawi-mazzel-dragger.jpg',
    true
  ),
  (
    'ptw-mazzel-dragger-46',
    'komersial-espresso',
    'medium-dark',
    'MAZZEL DRAGGER 46',
    '40% Arabika / 60% Robusta',
    'BLEND INDONESIA',
    '900 - 1.300 MDPL',
    'Commercial Blend',
    array['Dark Cocoa', 'Nutty', 'Bold'],
    'Rendah',
    'Heavy',
    'Sedang',
    81.0,
    'Sangrai: Fresh Batch',
    4.6,
    'Komersial',
    array['Komersial Espresso Blend', 'Espresso'],
    'Dark Cocoa, Nutty, Bold',
    'Racikan komersial 40% arabika dan 60% robusta untuk espresso yang pekat dan mudah diaplikasikan. Rasa cokelat gelap dan kacang panggang tetap menonjol pada es kopi susu.',
    '/assets/patawi-mazzel-dragger.jpg',
    true
  ),
  (
    'ptw-mazzel-dragger-55',
    'komersial-espresso',
    'medium-dark',
    'MAZZEL DRAGGER 55',
    '50% Arabika / 50% Robusta',
    'BLEND INDONESIA',
    '1.000 - 1.400 MDPL',
    'Commercial Blend',
    array['Chocolate', 'Roasted Nut', 'Balanced Bold'],
    'Rendah-Sedang',
    'Bold',
    'Sedang',
    82.0,
    'Sangrai: Fresh Batch',
    4.7,
    'Best Value',
    array['Komersial Espresso Blend', 'Espresso'],
    'Chocolate, Roasted Nut, Balanced Bold',
    'Blend komersial 50/50 dengan keseimbangan body dan aroma. Memberikan rasa cokelat, kacang panggang, dan tendangan robusta yang pas untuk kopi susu kekinian.',
    '/assets/patawi-mazzel-dragger.jpg',
    true
  ),
  (
    'ptw-mazzel-dragger-64',
    'komersial-espresso',
    'medium-dark',
    'MAZZEL DRAGGER 64',
    '60% Arabika / 40% Robusta',
    'BLEND INDONESIA',
    '1.100 - 1.500 MDPL',
    'Commercial Blend',
    array['Cocoa', 'Caramel', 'Smooth Bold'],
    'Sedang',
    'Medium-Bold',
    'Sedang-Tinggi',
    83.0,
    'Sangrai: Fresh Batch',
    4.7,
    'Komersial',
    array['Komersial Espresso Blend', 'Espresso'],
    'Cocoa, Caramel, Smooth Bold',
    'Komposisi 60% arabika dan 40% robusta untuk profil komersial yang lebih halus. Cocoa dan karamel terasa jelas dengan body yang tetap kuat untuk campuran susu.',
    '/assets/patawi-mazzel-dragger.jpg',
    true
  ),
  (
    'ptw-mazzel-dragger-73',
    'komersial-espresso',
    'medium-dark',
    'MAZZEL DRAGGER 73',
    '70% Arabika / 30% Robusta',
    'BLEND INDONESIA',
    '1.200 - 1.500 MDPL',
    'Commercial Blend',
    array['Brown Sugar', 'Cocoa', 'Rounded'],
    'Sedang',
    'Medium-Bold',
    'Tinggi',
    84.0,
    'Sangrai: Fresh Batch',
    4.8,
    'Komersial',
    array['Komersial Espresso Blend', 'Espresso'],
    'Brown Sugar, Cocoa, Rounded',
    'Blend 70% arabika dan 30% robusta untuk kedai yang ingin rasa lebih manis dan aromatik tanpa kehilangan body. Cocok untuk espresso-based drink yang clean.',
    '/assets/patawi-mazzel-dragger.jpg',
    true
  ),
  (
    'ptw-mazzel-dragger-100',
    'komersial-espresso',
    'medium-dark',
    'MAZZEL DRAGGER 100',
    '100% Arabika',
    'BLEND ARABIKA INDONESIA',
    '1.300 - 1.700 MDPL',
    'Commercial Blend',
    array['Caramel', 'Sweet Cocoa', 'Clean'],
    'Medium',
    'Medium',
    'Tinggi',
    85.0,
    'Sangrai: Fresh Batch',
    4.8,
    '100% Arabika',
    array['Komersial Espresso Blend', 'Espresso'],
    'Caramel, Sweet Cocoa, Clean',
    'Pilihan 100% arabika pada lini komersial untuk rasa yang lebih bersih dan manis. Karamel dan cocoa manis tampil seimbang, cocok untuk menu kopi susu premium.',
    '/assets/patawi-mazzel-dragger.jpg',
    true
  ),

  -- Robusta
  (
    'ptw-fine-robusta-temanggung',
    'robusta',
    'medium',
    'FINE ROBUSTA TEMANGGUNG',
    'Fine Robusta Temanggung',
    'TEMANGGUNG, JATENG',
    '600 - 900 MDPL',
    'Natural',
    array['Dark Chocolate', 'Palm Sugar', 'Earthy'],
    'Rendah',
    'Heavy',
    'Sedang',
    83.0,
    'Sangrai: Fresh Batch',
    4.7,
    'Fine Robusta',
    array['Robusta', 'Espresso'],
    'Dark Chocolate, Palm Sugar, Earthy',
    'Fine robusta asal Temanggung, Jawa Tengah dengan karakter cokelat gelap, gula aren, dan sentuhan earthy yang bersih. Cocok untuk pecinta robusta dengan body kuat dan aftertaste panjang.',
    '/assets/patawi-robusta.jpg',
    true
  ),
  (
    'ptw-komersial-robusta',
    'robusta',
    'medium-dark',
    'KOMERSIAL ROBUSTA',
    'Robusta Komersial',
    'JAWA TENGAH',
    '500 - 900 MDPL',
    'Natural',
    array['Bold Cocoa', 'Smoky', 'Strong Body'],
    'Rendah',
    'Very Heavy',
    'Rendah-Sedang',
    80.5,
    'Sangrai: Fresh Batch',
    4.6,
    'Komersial',
    array['Robusta', 'Espresso'],
    'Bold Cocoa, Smoky, Strong Body',
    'Robusta komersial Jawa Tengah dengan profil pekat, smoky, dan body sangat kuat. Pilihan ekonomis untuk kopi tubruk, espresso blend, atau kebutuhan kedai volume tinggi.',
    '/assets/patawi-robusta.jpg',
    true
  )
on conflict (id) do update
set
  category_id = excluded.category_id,
  roast_id = excluded.roast_id,
  name = excluded.name,
  subtitle = excluded.subtitle,
  region = excluded.region,
  altitude = excluded.altitude,
  process = excluded.process,
  flavor_notes = excluded.flavor_notes,
  acidity_score = excluded.acidity_score,
  body_score = excluded.body_score,
  sweetness_score = excluded.sweetness_score,
  cupping_score = excluded.cupping_score,
  roast_date_label = excluded.roast_date_label,
  rating = excluded.rating,
  badge_tag = excluded.badge_tag,
  brew_methods = excluded.brew_methods,
  tasting_notes = excluded.tasting_notes,
  description = excluded.description,
  image_url = excluded.image_url,
  is_active = excluded.is_active,
  deleted_at = null;

-- 5) Upsert all 30 official product variants (deterministic UUIDs, SKU upsert updates prices/active).
insert into public.product_variants (
  id, product_id, sku, size_grams, weight_grams, price_regular, price_member, stock, is_active
)
values
  -- FIJNE DAG 25/75
  ('33333333-3333-4333-8333-000000000001', 'ptw-fijne-dag-25-75', 'PTW-FD2575-200',  200,  240,  45000,  40000, 25, true),
  ('33333333-3333-4333-8333-000000000002', 'ptw-fijne-dag-25-75', 'PTW-FD2575-500',  500,  560, 100000,  95000, 15, true),
  ('33333333-3333-4333-8333-000000000003', 'ptw-fijne-dag-25-75', 'PTW-FD2575-1000', 1000, 1100, 175000, 170000, 10, true),
  -- FIJNE DAG 46
  ('33333333-3333-4333-8333-000000000011', 'ptw-fijne-dag-46',    'PTW-FD46-200',    200,  240,  50000,  45000, 25, true),
  ('33333333-3333-4333-8333-000000000012', 'ptw-fijne-dag-46',    'PTW-FD46-500',    500,  560, 105000, 100000, 15, true),
  ('33333333-3333-4333-8333-000000000013', 'ptw-fijne-dag-46',    'PTW-FD46-1000',   1000, 1100, 185000, 180000, 10, true),
  -- FIJNE DAG 55
  ('33333333-3333-4333-8333-000000000021', 'ptw-fijne-dag-55',    'PTW-FD55-200',    200,  240,  60000,  55000, 25, true),
  ('33333333-3333-4333-8333-000000000022', 'ptw-fijne-dag-55',    'PTW-FD55-500',    500,  560, 110000, 105000, 15, true),
  ('33333333-3333-4333-8333-000000000023', 'ptw-fijne-dag-55',    'PTW-FD55-1000',   1000, 1100, 200000, 195000, 10, true),
  -- FIJNE DAG 64
  ('33333333-3333-4333-8333-000000000031', 'ptw-fijne-dag-64',    'PTW-FD64-200',    200,  240,  65000,  60000, 25, true),
  ('33333333-3333-4333-8333-000000000032', 'ptw-fijne-dag-64',    'PTW-FD64-500',    500,  560, 115000, 110000, 15, true),
  ('33333333-3333-4333-8333-000000000033', 'ptw-fijne-dag-64',    'PTW-FD64-1000',   1000, 1100, 205000, 200000, 10, true),
  -- FIJNE DAG 73
  ('33333333-3333-4333-8333-000000000041', 'ptw-fijne-dag-73',    'PTW-FD73-200',    200,  240,  70000,  65000, 25, true),
  ('33333333-3333-4333-8333-000000000042', 'ptw-fijne-dag-73',    'PTW-FD73-500',    500,  560, 120000, 115000, 15, true),
  ('33333333-3333-4333-8333-000000000043', 'ptw-fijne-dag-73',    'PTW-FD73-1000',   1000, 1100, 215000, 210000, 10, true),
  -- FIJNE DAG 100
  ('33333333-3333-4333-8333-000000000051', 'ptw-fijne-dag-100',   'PTW-FD100-200',   200,  240,  90000,  85000, 25, true),
  ('33333333-3333-4333-8333-000000000052', 'ptw-fijne-dag-100',   'PTW-FD100-500',   500,  560, 130000, 125000, 15, true),
  ('33333333-3333-4333-8333-000000000053', 'ptw-fijne-dag-100',   'PTW-FD100-1000',  1000, 1100, 250000, 240000, 10, true),

  -- MAZZEL DRAGGER (1kg only)
  ('33333333-3333-4333-8333-000000000101', 'ptw-mazzel-dragger-25-75', 'PTW-MD2575-1000', 1000, 1100, 160000, 155000, 20, true),
  ('33333333-3333-4333-8333-000000000111', 'ptw-mazzel-dragger-46',    'PTW-MD46-1000',   1000, 1100, 170000, 165000, 20, true),
  ('33333333-3333-4333-8333-000000000121', 'ptw-mazzel-dragger-55',    'PTW-MD55-1000',   1000, 1100, 175000, 170000, 20, true),
  ('33333333-3333-4333-8333-000000000131', 'ptw-mazzel-dragger-64',    'PTW-MD64-1000',   1000, 1100, 185000, 180000, 20, true),
  ('33333333-3333-4333-8333-000000000141', 'ptw-mazzel-dragger-73',    'PTW-MD73-1000',   1000, 1100, 190000, 185000, 20, true),
  ('33333333-3333-4333-8333-000000000151', 'ptw-mazzel-dragger-100',   'PTW-MD100-1000',  1000, 1100, 225000, 215000, 20, true),

  -- FINE ROBUSTA TEMANGGUNG
  ('33333333-3333-4333-8333-000000000201', 'ptw-fine-robusta-temanggung', 'PTW-FRT-200',  200,  240,  55000,  50000, 25, true),
  ('33333333-3333-4333-8333-000000000202', 'ptw-fine-robusta-temanggung', 'PTW-FRT-500',  500,  560,  85000,  80000, 15, true),
  ('33333333-3333-4333-8333-000000000203', 'ptw-fine-robusta-temanggung', 'PTW-FRT-1000', 1000, 1100, 160000, 155000, 10, true),

  -- KOMERSIAL ROBUSTA
  ('33333333-3333-4333-8333-000000000211', 'ptw-komersial-robusta', 'PTW-KR-200',  200,  240,  45000,  40000, 25, true),
  ('33333333-3333-4333-8333-000000000212', 'ptw-komersial-robusta', 'PTW-KR-500',  500,  560,  80000,  75000, 15, true),
  ('33333333-3333-4333-8333-000000000213', 'ptw-komersial-robusta', 'PTW-KR-1000', 1000, 1100, 145000, 140000, 10, true)
on conflict (sku) do update
set
  product_id = excluded.product_id,
  size_grams = excluded.size_grams,
  weight_grams = excluded.weight_grams,
  price_regular = excluded.price_regular,
  price_member = excluded.price_member,
  is_active = true;

-- Seed initial stock movements for new variants (only where not already recorded).
insert into public.stock_movements (variant_id, delta, balance_after, reason, note)
select
  pv.id,
  pv.stock,
  pv.stock,
  'initial_stock',
  'Stok awal katalog resmi Patawi Pricelist Januari 2026'
from public.product_variants pv
where (pv.sku like 'PTW-FD%' or pv.sku like 'PTW-MD%' or pv.sku like 'PTW-FRT-%' or pv.sku like 'PTW-KR-%')
  and not exists (
    select 1
    from public.stock_movements sm
    where sm.variant_id = pv.id
      and sm.reason = 'initial_stock'
  );

-- 6) Update shipping_config: unify to methods + couriers schema, Purwokerto Utara (no Jakarta/Senopati).
update public.store_settings
set value =
  jsonb_set(
    jsonb_set(
      jsonb_set(
        coalesce(value, '{}'::jsonb),
        '{origin_city}',
        '"Purwokerto Utara, Banyumas"'::jsonb,
        true
      ),
      '{methods}',
      jsonb_build_object(
        'self_pickup', jsonb_build_object(
          'enabled', true,
          'label', 'Pick Up di Outlet (Purwokerto)',
          'flat_fee', 0,
          'address', 'Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab. Banyumas, Jawa Tengah 53171'
        ),
        'in_house', jsonb_build_object(
          'enabled', coalesce((value #> '{methods,in_house,enabled}')::boolean, true),
          'label', coalesce(value #>> '{methods,in_house,label}', 'Kurir In-House Patawi'),
          'flat_fee', coalesce((value #>> '{methods,in_house,flat_fee}')::int, 15000),
          'areas', coalesce(value #> '{methods,in_house,areas}', '["purwokerto utara","purwokerto selatan","purwokerto barat","purwokerto timur","sokaraja","banyumas"]'::jsonb)
        ),
        'expedition', jsonb_build_object(
          'enabled', coalesce((value #> '{methods,expedition,enabled}')::boolean, true),
          'label', coalesce(value #>> '{methods,expedition,label}', 'Ekspedisi (JNE/SiCepat)'),
          'base_per_kg', coalesce((value #>> '{methods,expedition,base_per_kg}')::int, 22000),
          'area_rates_per_kg', coalesce(value #> '{methods,expedition,area_rates_per_kg}', '{"jateng":22000,"jogja":24000,"jabar":26000,"jakarta":30000,"jatim":30000,"bali":38000,"luar_jawa":45000}'::jsonb)
        )
      ),
      true
    ),
    '{couriers}',
    jsonb_build_object(
      'gosend', jsonb_build_object('enabled', true, 'label', 'Kurir In-House (Area Purwokerto)', 'flat_fee', 15000, 'eta', 'Kilat 25-60 Menit (Area Purwokerto)'),
      'jne_reg', jsonb_build_object('enabled', true, 'label', 'JNE Regular / SiCepat', 'flat_fee', 22000, 'eta', 'Estimasi 2-3 Hari'),
      'jne_yes', jsonb_build_object('enabled', true, 'label', 'JNE YES (Next Day)', 'flat_fee', 35000, 'eta', 'Besok Sampai (Kota Besar)'),
      'pickup', jsonb_build_object('enabled', true, 'label', 'Pick Up di Outlet (Purwokerto)', 'flat_fee', 0, 'address', 'Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab. Banyumas, Jawa Tengah 53171', 'eta', 'Ambil di outlet')
    ),
    true
  )
where key = 'shipping_config';

-- If shipping_config row does not exist yet, insert a safe default with required fields.
insert into public.store_settings (key, value)
select
  'shipping_config',
  '{"origin_city":"Purwokerto Utara, Banyumas","methods":{"self_pickup":{"enabled":true,"label":"Pick Up di Outlet (Purwokerto)","flat_fee":0,"address":"Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab. Banyumas, Jawa Tengah 53171"},"in_house":{"enabled":true,"label":"Kurir In-House Patawi","flat_fee":15000,"areas":["purwokerto utara","purwokerto selatan","purwokerto barat","purwokerto timur","sokaraja","banyumas"]},"expedition":{"enabled":true,"label":"Ekspedisi (JNE/SiCepat)","base_per_kg":22000,"area_rates_per_kg":{"jateng":22000,"jogja":24000,"jabar":26000,"jakarta":30000,"jatim":30000,"bali":38000,"luar_jawa":45000}}},"couriers":{"gosend":{"enabled":true,"label":"Kurir In-House (Area Purwokerto)","flat_fee":15000,"eta":"Kilat 25-60 Menit (Area Purwokerto)"},"jne_reg":{"enabled":true,"label":"JNE Regular / SiCepat","flat_fee":22000,"eta":"Estimasi 2-3 Hari"},"jne_yes":{"enabled":true,"label":"JNE YES (Next Day)","flat_fee":35000,"eta":"Besok Sampai (Kota Besar)"},"pickup":{"enabled":true,"label":"Pick Up di Outlet (Purwokerto)","flat_fee":0,"address":"Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab. Banyumas, Jawa Tengah 53171","eta":"Ambil di outlet"}}}'::jsonb
where not exists (
  select 1 from public.store_settings where key = 'shipping_config'
);

commit;
-- END SECTION: 005_update_patawi_pricelist_2026.sql

-- -----------------------------------------------------------------------------
-- BEGIN SECTION: 006_handoff_security_rls.sql
-- -----------------------------------------------------------------------------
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
-- END SECTION: 006_handoff_security_rls.sql

-- -----------------------------------------------------------------------------
-- BEGIN SECTION: 007_product_images_storage.sql
-- -----------------------------------------------------------------------------
-- 007_product_images_storage.sql
-- Supabase Storage bucket for Admin product image uploads (JPG, PNG, WebP, max 2 MB).
-- Safe/idempotent to re-run. Review before executing in production.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "product_images_public_read" on storage.objects;
drop policy if exists "product_images_admin_insert" on storage.objects;
drop policy if exists "product_images_admin_update" on storage.objects;
drop policy if exists "product_images_admin_delete" on storage.objects;

create policy "product_images_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'product-images');

create policy "product_images_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.user_profiles up
      where up.id = auth.uid()
        and up.role in ('admin', 'owner')
    )
  );

create policy "product_images_admin_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.user_profiles up
      where up.id = auth.uid()
        and up.role in ('admin', 'owner')
    )
  )
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.user_profiles up
      where up.id = auth.uid()
        and up.role in ('admin', 'owner')
    )
  );

create policy "product_images_admin_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.user_profiles up
      where up.id = auth.uid()
        and up.role in ('admin', 'owner')
    )
  );

commit;
-- END SECTION: 007_product_images_storage.sql

-- -----------------------------------------------------------------------------
-- BEGIN SECTION: 008_production_cleanup.sql
-- -----------------------------------------------------------------------------
-- Patawi BrewSpace — 008 Production Cleanup & RLS Hardening
-- Idempotent migration: safe to run repeatedly in Supabase SQL Editor.

begin;

-- 1) Deactivate demo & legacy Jakarta promo vouchers seeded by migration 004.
update public.vouchers
set is_active = false,
    updated_at = now()
where code in ('SENOPATI10', 'PATAWIFRESH', 'BEANS20');

-- 2) Deactivate unused legacy roast levels (2026 catalog uses Medium & Medium-Dark only).
update public.roast_levels
set is_active = false
where id in ('light', 'light-med');

-- 3) Align shipping_config: disable JNE/expedition presets and include 'purwokerto'
--    in in_house areas so default Purwokerto checkouts always pass area validation.
update public.store_settings
set value = jsonb_set(
  jsonb_set(
    jsonb_set(
      jsonb_set(
        value,
        '{methods,expedition,enabled}',
        'false'::jsonb,
        true
      ),
      '{couriers,jne_reg,enabled}',
      'false'::jsonb,
      true
    ),
    '{couriers,jne_yes,enabled}',
    'false'::jsonb,
    true
  ),
  '{methods,in_house,areas}',
  '["purwokerto","purwokerto utara","purwokerto selatan","purwokerto barat","purwokerto timur","sokaraja","banyumas"]'::jsonb,
  true
),
updated_at = now()
where key = 'shipping_config';

-- 4) Fix RLS regression from migration 006: only expose product variants whose parent
--    product is active and not soft-deleted.
drop policy if exists "catalog_public_read_product_variants" on public.product_variants;
create policy "catalog_public_read_product_variants"
  on public.product_variants for select
  to anon, authenticated
  using (
    is_active = true
    and exists (
      select 1
      from public.products p
      where p.id = product_variants.product_id
        and p.is_active = true
        and p.deleted_at is null
    )
  );

-- 5) Seed default public store contact metadata (non-sensitive, safe for public read).
insert into public.store_settings (key, value)
values (
  'store_contact',
  jsonb_build_object(
    'address', 'Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab. Banyumas, Jawa Tengah 53171',
    'whatsapp', '+62 813 2755 9999',
    'whatsapp_digits', '6281327559999',
    'hours', 'Setiap hari · 08.00 – 21.00 WIB'
  )
)
on conflict (key) do nothing;

drop policy if exists "store_settings_public_read_safe" on public.store_settings;
create policy "store_settings_public_read_safe"
  on public.store_settings for select
  to anon, authenticated
  using (key in ('store_status', 'shipping_config', 'store_contact'));

commit;
-- END SECTION: 008_production_cleanup.sql

-- -----------------------------------------------------------------------------
-- BEGIN SECTION: 009_user_addresses_and_prefs.sql
-- -----------------------------------------------------------------------------
-- Patawi BrewSpace — 009 User Addresses & Brewing Preferences
-- Additive, idempotent migration: safe to run after 008_production_cleanup.sql in Supabase SQL Editor.

begin;

-- 1) Optional brewing & fulfillment defaults on user_profiles.
alter table public.user_profiles
  add column if not exists default_grind text
    check (default_grind is null or default_grind in ('Biji Utuh', 'Giling Kasar', 'Giling Medium', 'Giling Halus')),
  add column if not exists default_courier text
    check (default_courier is null or default_courier in ('gosend', 'pickup'));

-- 2) Saved delivery addresses per authenticated user (app enforces max 5 per user).
create table if not exists public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 40),
  recipient_name text not null check (char_length(btrim(recipient_name)) between 2 and 120),
  recipient_wa text not null check (recipient_wa ~ '^628[0-9]{8,14}$'),
  address text not null check (char_length(btrim(address)) between 5 and 500),
  city text not null check (char_length(btrim(city)) between 3 and 120),
  postal_code text not null default '' check (char_length(postal_code) <= 12),
  delivery_note text not null default '' check (char_length(delivery_note) <= 200),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_addresses_user_id_idx
  on public.user_addresses (user_id, created_at desc);

-- Enforce at most one default address per user at the database level.
create unique index if not exists user_addresses_one_default_per_user_idx
  on public.user_addresses (user_id)
  where is_default = true;

drop trigger if exists user_addresses_set_updated_at on public.user_addresses;
create trigger user_addresses_set_updated_at
  before update on public.user_addresses
  for each row
  execute function private.set_updated_at();

-- 3) Strict RLS: direct PostgREST writes are revoked so all mutations go through server APIs
--    (enforcing the 5-address cap and atomic default-address switching). Matches user_profiles (006).
alter table public.user_addresses enable row level security;

revoke all on public.user_addresses from public, anon, authenticated;
grant select on public.user_addresses to authenticated;

drop policy if exists "user_addresses_select_own" on public.user_addresses;
create policy "user_addresses_select_own"
  on public.user_addresses for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_addresses_insert_own" on public.user_addresses;
drop policy if exists "user_addresses_update_own" on public.user_addresses;
drop policy if exists "user_addresses_delete_own" on public.user_addresses;

commit;
-- END SECTION: 009_user_addresses_and_prefs.sql

-- BEGIN SECTION: 010_go_live_hardening.sql
begin;

grant select on public.order_status_logs to authenticated;

do $$
declare
  v_demo_product_ids text[] := array[
    'espresso-house-blend',
    'fijne-arabica',
    'gayo-natural',
    'mazzel-blend',
    'ptw-aceh-gayo-1',
    'ptw-bali-kintamani-3',
    'ptw-flores-bajawa-5',
    'ptw-house-blend-4',
    'ptw-toraja-sapan-2',
    'robusta-banyumas'
  ];
begin
  update public.products p
  set is_active = false,
      deleted_at = coalesce(p.deleted_at, now())
  where p.id = any(v_demo_product_ids)
    and exists (
      select 1 from public.order_items oi where oi.product_id = p.id
    );

  update public.product_variants pv
  set is_active = false
  from public.products p
  where pv.product_id = p.id
    and (p.is_active = false or p.deleted_at is not null)
    and pv.is_active = true;

  delete from public.stock_movements sm
  using public.product_variants pv
  where sm.variant_id = pv.id
    and pv.product_id = any(v_demo_product_ids)
    and not exists (
      select 1 from public.order_items oi where oi.product_id = pv.product_id
    );

  delete from public.user_favorites uf
  where uf.product_id = any(v_demo_product_ids)
    and not exists (
      select 1 from public.order_items oi where oi.product_id = uf.product_id
    );

  delete from public.product_variants pv
  where pv.product_id = any(v_demo_product_ids)
    and not exists (
      select 1 from public.order_items oi where oi.product_id = pv.product_id
    );

  delete from public.products p
  where p.id = any(v_demo_product_ids)
    and not exists (
      select 1 from public.order_items oi where oi.product_id = p.id
    );

  delete from public.categories c
  where c.is_active = false
    and not exists (
      select 1 from public.products p where p.category_id = c.id
    );

  delete from public.roast_levels r
  where r.is_active = false
    and not exists (
      select 1 from public.products p where p.roast_id = r.id
    );

  delete from public.vouchers v
  where v.code in ('SENOPATI10', 'PATAWIFRESH', 'BEANS20')
    and not exists (
      select 1 from public.orders o where o.voucher_code = v.code
    );
end $$;

drop index if exists public.courier_earnings_courier_id_created_at_idx;
drop index if exists public.courier_earnings_order_id_uidx;

create index if not exists orders_voucher_code_idx
  on public.orders (voucher_code)
  where voucher_code is not null;

drop policy if exists "user_profiles_select_own" on public.user_profiles;
create policy "user_profiles_select_own"
  on public.user_profiles for select
  to authenticated
  using (id = (select auth.uid()));

drop policy if exists "user_favorites_select_own" on public.user_favorites;
create policy "user_favorites_select_own"
  on public.user_favorites for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "user_favorites_insert_own" on public.user_favorites;
create policy "user_favorites_insert_own"
  on public.user_favorites for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "user_favorites_delete_own" on public.user_favorites;
create policy "user_favorites_delete_own"
  on public.user_favorites for delete
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "orders_select_own" on public.orders;
create policy "orders_select_own"
  on public.orders for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "order_items_select_own" on public.order_items;
create policy "order_items_select_own"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id and o.user_id = (select auth.uid())
    )
  );

drop policy if exists "order_status_logs_select_own" on public.order_status_logs;
create policy "order_status_logs_select_own"
  on public.order_status_logs for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_status_logs.order_id and o.user_id = (select auth.uid())
    )
  );

drop policy if exists "courier_earnings_select_own" on public.courier_earnings;
create policy "courier_earnings_select_own"
  on public.courier_earnings for select
  to authenticated
  using (courier_id = (select auth.uid()));

commit;
-- END SECTION: 010_go_live_hardening.sql
