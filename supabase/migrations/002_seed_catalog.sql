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
