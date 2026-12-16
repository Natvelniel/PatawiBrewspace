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
