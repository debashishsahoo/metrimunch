-- SAMPLE DATA FOR LOCAL DEVELOPMENT ONLY (continued).
--
-- More fictional vendors and products so browsing, filtering and sorting
-- have something to work with. Every name is invented, every root row is
-- flagged is_sample, and the numbers describe no real product. Rows are
-- looked up by slug to keep this file readable.

-- Vendors and locations --------------------------------------------------------

insert into public.vendors (slug, name, vendor_type, is_sample) values
  ('sample-noodle-house', 'Sample Noodle House', 'restaurant_chain', true),
  ('sample-bottle-shop', 'Sample Bottle Shop', 'liquor_retailer', true);

insert into public.vendor_locations (vendor_id, name, external_store_id, suburb, state, postcode)
select id, 'Sample Noodle House Brunswick', 'N-001', 'Brunswick', 'VIC', '3056' from public.vendors where slug = 'sample-noodle-house'
union all
select id, 'Sample Bottle Shop Northcote', 'B-001', 'Northcote', 'VIC', '3070' from public.vendors where slug = 'sample-bottle-shop';

-- Restaurant items without customisation ----------------------------------------
-- Each gets one "Regular" variant, one standard build with per-serving
-- nutrition, and one price at the vendor's sample location.

create temporary table sample_menu (
  vendor_slug text, category_slug text, category_name text, item_slug text, item_name text, description text,
  serving_g numeric, kj numeric, kcal numeric, protein numeric, carbs numeric, sugars numeric,
  fat numeric, sat_fat numeric, fibre numeric, sodium numeric, price_cents integer
);

insert into sample_menu values
  ('sample-noodle-house', 'noodles', 'Noodles', 'chicken-laksa', 'Chicken Laksa',
   'Rice noodles in coconut curry broth with chicken, tofu puffs and bean sprouts.',
   650, 3350, 800, 38, 70, 8, 40, 22, 5, 2400, 1850),
  ('sample-noodle-house', 'noodles', 'Noodles', 'beef-pho', 'Beef Pho',
   'Rice noodles in beef broth with sliced beef, herbs and lime.',
   700, 2300, 550, 40, 62, 6, 14, 5, 3, 2800, 1700),
  ('sample-noodle-house', 'rice-bowls', 'Rice bowls', 'teriyaki-salmon-bowl', 'Teriyaki Salmon Bowl',
   'Grilled salmon, teriyaki glaze, rice, edamame and pickled vegetables.',
   480, 2720, 650, 36, 82, 14, 18, 4, 4, 1600, 1990),
  ('sample-noodle-house', 'rice-bowls', 'Rice bowls', 'tofu-poke-bowl', 'Tofu Poke Bowl',
   'Marinated tofu, brown rice, avocado, cucumber and sesame dressing.',
   420, 2010, 480, 22, 60, 9, 16, 2.5, 8, 1200, 1650),
  ('sample-burrito-bar', 'burritos', 'Burritos', 'chicken-burrito', 'Chicken Burrito',
   'Grilled chicken, rice, beans, cheese and salsa in a flour tortilla.',
   520, 3240, 775, 46, 86, 5, 26, 11, 8, 1900, 1590),
  ('sample-burrito-bar', 'sides', 'Sides', 'corn-chips-guacamole', 'Corn Chips and Guacamole',
   'A bowl of corn chips with fresh guacamole.',
   232, 3160, 755, 9, 70, 2, 48, 7, 10, 900, 850);

insert into public.menu_categories (vendor_id, slug, name)
select distinct v.id, m.category_slug, m.category_name
from sample_menu m join public.vendors v on v.slug = m.vendor_slug
on conflict (vendor_id, slug) do nothing;

insert into public.menu_items (vendor_id, menu_category_id, slug, name, description, is_sample)
select v.id, c.id, m.item_slug, m.item_name, m.description, true
from sample_menu m
join public.vendors v on v.slug = m.vendor_slug
join public.menu_categories c on c.vendor_id = v.id and c.slug = m.category_slug;

insert into public.menu_item_variants (menu_item_id, slug, size_label, is_default)
select i.id, 'regular', 'Regular', true
from sample_menu m join public.vendors v on v.slug = m.vendor_slug
join public.menu_items i on i.vendor_id = v.id and i.slug = m.item_slug;

insert into public.menu_configurations (variant_id, label, is_standard)
select mv.id, m.item_name, true
from sample_menu m join public.vendors v on v.slug = m.vendor_slug
join public.menu_items i on i.vendor_id = v.id and i.slug = m.item_slug
join public.menu_item_variants mv on mv.menu_item_id = i.id;

insert into public.nutrition_profiles (
  menu_configuration_id, basis, serving_quantity, serving_unit,
  energy_kj, energy_kcal, protein_g, carbohydrate_g, sugars_g, fat_total_g, fat_saturated_g, fibre_g, sodium_mg,
  source_document_id, source_locator, verification_status
)
select mc.id, 'per_serving', m.serving_g, 'g',
       m.kj, m.kcal, m.protein, m.carbs, m.sugars, m.fat, m.sat_fat, m.fibre, m.sodium,
       '00000000-0000-4000-8000-000000000102', 'sample: ' || m.item_slug, 'official'
from sample_menu m join public.vendors v on v.slug = m.vendor_slug
join public.menu_items i on i.vendor_id = v.id and i.slug = m.item_slug
join public.menu_item_variants mv on mv.menu_item_id = i.id
join public.menu_configurations mc on mc.variant_id = mv.id;

insert into public.price_observations (
  menu_item_variant_id, vendor_id, vendor_location_id, channel, price_cents,
  first_seen_at, last_seen_at, source_document_id, verification_status
)
select mv.id, v.id, l.id, 'online_pickup', m.price_cents,
       '2026-11-01', '2026-11-29', '00000000-0000-4000-8000-000000000102', 'manually_collected'
from sample_menu m join public.vendors v on v.slug = m.vendor_slug
join public.vendor_locations l on l.vendor_id = v.id
join public.menu_items i on i.vendor_id = v.id and i.slug = m.item_slug
join public.menu_item_variants mv on mv.menu_item_id = i.id;

-- Packaged products ------------------------------------------------------------

insert into public.brands (slug, name, is_sample) values
  ('sample-shake-co', 'Sample Shake Co', true),
  ('sample-bar-co', 'Sample Bar Co', true),
  ('sample-kitchen', 'Sample Kitchen', true),
  ('sample-brewing-co', 'Sample Brewing Co', true);

insert into public.product_categories (parent_id, slug, name)
select null, slug, name from (values
  ('drinks', 'Drinks'), ('snacks', 'Snacks'), ('meals', 'Meals'), ('alcohol', 'Alcohol')
) as roots (slug, name);

insert into public.product_categories (parent_id, slug, name)
select p.id, c.slug, c.name from (values
  ('drinks', 'protein-drinks', 'Protein drinks'),
  ('snacks', 'protein-bars', 'Protein bars'),
  ('meals', 'ready-meals', 'Ready meals'),
  ('dairy', 'cottage-cheese', 'Cottage cheese'),
  ('alcohol', 'beer', 'Beer'),
  ('alcohol', 'cider', 'Cider')
) as c (parent_slug, slug, name)
join public.product_categories p on p.slug = c.parent_slug;

create temporary table sample_products (
  brand_slug text, category_slug text, product_slug text, name text, flavour text, is_alcoholic boolean,
  basis text, kj numeric, kcal numeric, protein numeric, carbs numeric, sugars numeric,
  fat numeric, sat_fat numeric, fibre numeric, sodium numeric
);

-- Nutrition is per 100 g or per 100 ml, as printed on Australian panels.
-- The hazy IPA deliberately has no nutrition row: most beers don't publish one.
insert into sample_products values
  ('sample-dairy-co', 'high-protein-yoghurt', 'sample-protein-yoghurt-berry', 'Protein Yoghurt', 'Mixed Berry', false,
   'per_100g', 300, 72, 9.0, 6.2, 5.0, 0.2, 0.1, null, 48),
  ('sample-dairy-co', 'cottage-cheese', 'sample-cottage-cheese', 'Cottage Cheese', null, false,
   'per_100g', 400, 96, 12.0, 3.5, 3.5, 3.8, 2.4, null, 350),
  ('sample-shake-co', 'protein-drinks', 'sample-protein-milk-chocolate', 'High Protein Milk', 'Chocolate', false,
   'per_100ml', 240, 57, 6.2, 5.0, 4.4, 1.2, 0.8, null, 60),
  ('sample-bar-co', 'protein-bars', 'sample-protein-bar-peanut-caramel', 'Protein Bar', 'Peanut Caramel', false,
   'per_100g', 1650, 394, 33.0, 30.0, 3.0, 14.0, 6.0, 8.0, 300),
  ('sample-kitchen', 'ready-meals', 'sample-chicken-rice-meal', 'Chicken and Rice', null, false,
   'per_100g', 520, 124, 9.5, 14.0, 1.5, 3.2, 0.9, 1.2, 280),
  ('sample-kitchen', 'ready-meals', 'sample-beef-lasagne', 'Beef Lasagne', null, false,
   'per_100g', 610, 146, 7.8, 13.0, 3.0, 6.8, 3.5, 1.0, 330),
  ('sample-brewing-co', 'beer', 'sample-pale-ale', 'Pale Ale', null, true,
   'per_100ml', 175, 42, 0.4, 3.0, 0.5, 0, 0, null, 5),
  ('sample-brewing-co', 'beer', 'sample-ultra-low-carb-lager', 'Ultra Low Carb Lager', null, true,
   'per_100ml', 125, 30, 0.2, 0.9, 0, 0, 0, null, 4),
  ('sample-brewing-co', 'beer', 'sample-hazy-ipa', 'Hazy IPA', null, true,
   null, null, null, null, null, null, null, null, null, null),
  ('sample-brewing-co', 'cider', 'sample-apple-cider', 'Apple Cider', null, true,
   'per_100ml', 190, 45, 0, 4.6, 4.4, 0, 0, null, 5);

insert into public.products (brand_id, category_id, slug, name, flavour, is_alcoholic, is_sample)
select b.id, c.id, s.product_slug, s.name, s.flavour, s.is_alcoholic, true
from sample_products s
join public.brands b on b.slug = s.brand_slug
join public.product_categories c on c.slug = s.category_slug;

insert into public.nutrition_profiles (
  product_id, basis, energy_kj, energy_kcal, protein_g, carbohydrate_g, sugars_g,
  fat_total_g, fat_saturated_g, fibre_g, sodium_mg, source_document_id, source_locator, verification_status
)
select p.id, s.basis::public.nutrition_basis, s.kj, s.kcal, s.protein, s.carbs, s.sugars,
       s.fat, s.sat_fat, s.fibre, s.sodium, '00000000-0000-4000-8000-000000000102',
       'sample: ' || s.product_slug || ' panel', 'official'
from sample_products s join public.products p on p.slug = s.product_slug
where s.basis is not null;

insert into public.alcohol_attributes (product_id, beverage_type, abv_percent)
select p.id, a.beverage_type::public.beverage_type, a.abv
from (values
  ('sample-pale-ale', 'beer', 4.8),
  ('sample-ultra-low-carb-lager', 'beer', 4.2),
  ('sample-hazy-ipa', 'beer', 6.5),
  ('sample-apple-cider', 'cider', 5.0)
) as a (product_slug, beverage_type, abv)
join public.products p on p.slug = a.product_slug;

-- Packs. Serving size is what the label calls one serve.
create temporary table sample_variants (
  product_slug text, variant_slug text, pack_description text, units integer, unit_quantity numeric,
  unit_measure text, serving_quantity numeric, servings numeric, vendor_slug text, price_cents integer,
  container text, standard_drinks numeric
);

insert into sample_variants values
  ('sample-protein-yoghurt-berry', 'sample-protein-yoghurt-berry-170g', '170 g tub', 1, 170, 'g', 170, 1, 'sample-grocer', 250, null, null),
  ('sample-cottage-cheese', 'sample-cottage-cheese-250g', '250 g tub', 1, 250, 'g', 125, 2, 'sample-grocer', 400, null, null),
  ('sample-protein-milk-chocolate', 'sample-protein-milk-chocolate-500ml', '500 ml bottle', 1, 500, 'ml', 500, 1, 'sample-grocer', 420, null, null),
  ('sample-protein-bar-peanut-caramel', 'sample-protein-bar-peanut-caramel-60g', '60 g bar', 1, 60, 'g', 60, 1, 'sample-grocer', 350, null, null),
  ('sample-protein-bar-peanut-caramel', 'sample-protein-bar-peanut-caramel-4x60g', '4 × 60 g', 4, 60, 'g', 60, 4, 'sample-grocer', 1200, null, null),
  ('sample-chicken-rice-meal', 'sample-chicken-rice-meal-350g', '350 g tray', 1, 350, 'g', 350, 1, 'sample-grocer', 800, null, null),
  ('sample-beef-lasagne', 'sample-beef-lasagne-375g', '375 g tray', 1, 375, 'g', 375, 1, 'sample-grocer', 750, null, null),
  ('sample-pale-ale', 'sample-pale-ale-375ml', '375 ml can', 1, 375, 'ml', 375, 1, 'sample-bottle-shop', 500, 'can', 1.4),
  ('sample-pale-ale', 'sample-pale-ale-6x375ml', '6 × 375 ml cans', 6, 375, 'ml', 375, 6, 'sample-bottle-shop', 2200, 'can', 1.4),
  ('sample-ultra-low-carb-lager', 'sample-ultra-low-carb-lager-355ml', '355 ml bottle', 1, 355, 'ml', 355, 1, 'sample-bottle-shop', 450, 'bottle', 1.2),
  ('sample-hazy-ipa', 'sample-hazy-ipa-440ml', '440 ml can', 1, 440, 'ml', 440, 1, 'sample-bottle-shop', 750, 'can', 2.3),
  ('sample-apple-cider', 'sample-apple-cider-330ml', '330 ml bottle', 1, 330, 'ml', 330, 1, 'sample-bottle-shop', 480, 'bottle', 1.3);

insert into public.product_variants (product_id, slug, pack_description, units_per_pack, unit_quantity, unit_measure,
                                     serving_quantity, serving_unit, servings_per_pack)
select p.id, s.variant_slug, s.pack_description, s.units, s.unit_quantity, s.unit_measure::public.serving_unit,
       s.serving_quantity, s.unit_measure::public.serving_unit, s.servings
from sample_variants s join public.products p on p.slug = s.product_slug;

insert into public.alcohol_container_attributes (variant_id, container_type, container_volume_ml, labelled_standard_drinks)
select pv.id, s.container::public.container_type, s.unit_quantity, s.standard_drinks
from sample_variants s join public.product_variants pv on pv.slug = s.variant_slug
where s.container is not null;

insert into public.price_observations (
  product_variant_id, vendor_id, vendor_location_id, channel, price_cents,
  first_seen_at, last_seen_at, source_document_id, verification_status
)
select pv.id, v.id, l.id, 'in_store', s.price_cents,
       '2026-11-01', '2026-11-29', '00000000-0000-4000-8000-000000000102', 'manually_collected'
from sample_variants s
join public.product_variants pv on pv.slug = s.variant_slug
join public.vendors v on v.slug = s.vendor_slug
join public.vendor_locations l on l.vendor_id = v.id;

-- A second, older price for the vanilla yoghurt shows price history on its page.
insert into public.price_observations (
  product_variant_id, vendor_id, vendor_location_id, channel, price_cents,
  first_seen_at, last_seen_at, source_document_id, verification_status
)
select pv.id, v.id, l.id, 'in_store', 275, '2026-09-01', '2026-10-31',
       '00000000-0000-4000-8000-000000000102', 'manually_collected'
from public.product_variants pv, public.vendors v join public.vendor_locations l on l.vendor_id = v.id
where pv.slug = 'sample-protein-yoghurt-vanilla-170g' and v.slug = 'sample-grocer';

drop table sample_menu;
drop table sample_products;
drop table sample_variants;
