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

-- 3) Strict RLS: users can only read/manage their own addresses; anon has no access.
alter table public.user_addresses enable row level security;

revoke all on public.user_addresses from public, anon;
grant select, insert, update, delete on public.user_addresses to authenticated;

drop policy if exists "user_addresses_select_own" on public.user_addresses;
create policy "user_addresses_select_own"
  on public.user_addresses for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "user_addresses_insert_own" on public.user_addresses;
create policy "user_addresses_insert_own"
  on public.user_addresses for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_addresses_update_own" on public.user_addresses;
create policy "user_addresses_update_own"
  on public.user_addresses for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_addresses_delete_own" on public.user_addresses;
create policy "user_addresses_delete_own"
  on public.user_addresses for delete
  to authenticated
  using (auth.uid() = user_id);

commit;
