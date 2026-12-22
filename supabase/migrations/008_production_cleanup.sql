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
where slug in ('light', 'light-med');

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
