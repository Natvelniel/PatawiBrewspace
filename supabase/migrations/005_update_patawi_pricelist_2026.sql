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
