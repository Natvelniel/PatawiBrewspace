-- Patawi BrewSpace — 010 Go-Live Hardening, Demo Cleanup & Performance Optimization
-- Idempotent migration: safe to run after 009_user_addresses_and_prefs.sql.

begin;

-- 1) Activate the order_status_logs_select_own RLS policy created in migration 006.
grant select on public.order_status_logs to authenticated;

-- 2) Remove legacy demo products, variants, categories, roast levels, and demo vouchers
--    that have no order history; archive any demo product still referenced by historical orders.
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
  -- Archive demo products that still have historical order_items so FK integrity is preserved
  -- and they stay hidden from both /admin/products and the public storefront.
  update public.products p
  set is_active = false,
      deleted_at = coalesce(p.deleted_at, now())
  where p.id = any(v_demo_product_ids)
    and exists (
      select 1 from public.order_items oi where oi.product_id = p.id
    );

  -- Deactivate any variants belonging to inactive or soft-deleted products.
  update public.product_variants pv
  set is_active = false
  from public.products p
  where pv.product_id = p.id
    and (p.is_active = false or p.deleted_at is not null)
    and pv.is_active = true;

  -- Hard-delete demo products (and their unreferenced variants/stock_movements/favorites)
  -- that have zero order_items references.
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

  -- Hard-delete unused legacy demo categories, roast levels, and demo vouchers.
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

-- 3) Performance: remove duplicate indexes on courier_earnings & index orders(voucher_code) FK.
drop index if exists public.courier_earnings_courier_id_created_at_idx;
drop index if exists public.courier_earnings_order_id_uidx;

create index if not exists orders_voucher_code_idx
  on public.orders (voucher_code)
  where voucher_code is not null;

-- 4) Performance: optimize RLS policies to evaluate (select auth.uid()) once per statement
--    instead of once per row (fixes Supabase auth_rls_initplan warnings from migration 006).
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
