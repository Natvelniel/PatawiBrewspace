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
