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
create index stock_movements_order_id_idx on public.stock_movements (order_id) where order_id is not null;
create index stock_movements_actor_id_idx on public.stock_movements (actor_id) where actor_id is not null;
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
create index order_status_logs_actor_id_idx on public.order_status_logs (actor_id) where actor_id is not null;

create table public.payment_webhook_events (
  event_id text primary key,
  order_id text references public.orders(id) on delete set null,
  provider text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

create index payment_webhook_events_order_id_idx on public.payment_webhook_events (order_id) where order_id is not null;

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

create index notification_logs_order_id_idx on public.notification_logs (order_id) where order_id is not null;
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
