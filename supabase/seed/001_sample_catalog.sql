-- SAMPLE DATA FOR LOCAL DEVELOPMENT ONLY.
--
-- Every vendor, brand, product and source here is fictional and flagged
-- is_sample = true. The numbers are invented to exercise the UI and the
-- calculations; they describe no real product. This file only runs on
-- `supabase db reset` locally and is never applied to production.

-- Provenance -----------------------------------------------------------------

insert into public.sources (id, slug, name, source_type, access_method, access_allowed, access_notes, is_sample)
values ('00000000-0000-4000-8000-000000000101', 'metrimunch-sample-fixtures', 'MetriMunch sample fixtures',
        'sample_fixture', 'manual', true, 'Invented values for local development.', true);

insert into public.source_documents (id, source_id, title, effective_date, notes)
values ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000101',
        'Sample fixture set v1', '2026-11-29', 'Not a real document.');

-- A sample restaurant with a customisable bowl --------------------------------

insert into public.vendors (id, slug, name, vendor_type, is_sample) values
  ('00000000-0000-4000-8000-000000000201', 'sample-burrito-bar', 'Sample Burrito Bar', 'restaurant_chain', true),
  ('00000000-0000-4000-8000-000000000202', 'sample-grocer', 'Sample Grocer', 'supermarket', true);

insert into public.vendor_locations (id, vendor_id, name, external_store_id, suburb, state, postcode) values
  ('00000000-0000-4000-8000-000000000211', '00000000-0000-4000-8000-000000000201', 'Sample Burrito Bar Fitzroy', 'S-001', 'Fitzroy', 'VIC', '3065'),
  ('00000000-0000-4000-8000-000000000212', '00000000-0000-4000-8000-000000000202', 'Sample Grocer Carlton', 'G-001', 'Carlton', 'VIC', '3053');

insert into public.menu_categories (id, vendor_id, slug, name) values
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000201', 'bowls', 'Bowls');

insert into public.menu_items (id, vendor_id, menu_category_id, slug, name, description, is_sample) values
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000201',
   '00000000-0000-4000-8000-000000000301', 'burrito-bowl', 'Burrito Bowl',
   'Rice, beans, your choice of filling, cheese, lettuce and corn chips.', true);

insert into public.menu_item_variants (id, menu_item_id, slug, size_label, is_default) values
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000302', 'regular', 'Regular', true);

insert into public.components (id, vendor_id, slug, name, component_class) values
  ('00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000201', 'white-rice', 'White rice', 'base'),
  ('00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000201', 'black-beans', 'Black beans', 'legume'),
  ('00000000-0000-4000-8000-000000000403', '00000000-0000-4000-8000-000000000201', 'grilled-chicken', 'Grilled chicken', 'protein'),
  ('00000000-0000-4000-8000-000000000404', '00000000-0000-4000-8000-000000000201', 'ground-beef', 'Ground beef', 'protein'),
  ('00000000-0000-4000-8000-000000000405', '00000000-0000-4000-8000-000000000201', 'cheese', 'Cheese', 'cheese'),
  ('00000000-0000-4000-8000-000000000406', '00000000-0000-4000-8000-000000000201', 'lettuce', 'Lettuce', 'vegetable'),
  ('00000000-0000-4000-8000-000000000407', '00000000-0000-4000-8000-000000000201', 'corn-chips', 'Corn chips', 'topping'),
  ('00000000-0000-4000-8000-000000000408', '00000000-0000-4000-8000-000000000201', 'guacamole', 'Guacamole', 'topping');

insert into public.variant_components (variant_id, component_id, portion_quantity, portion_unit, is_removable) values
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000401', 150, 'g', true),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000402', 60, 'g', true),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000405', 30, 'g', true),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000406', 40, 'g', true),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000407', 15, 'g', true);

insert into public.modifier_groups (id, variant_id, slug, name, min_select, max_select, sort_order) values
  ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000303', 'filling', 'Filling', 1, 1, 1),
  ('00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000303', 'remove', 'Leave out', 0, null, 2),
  ('00000000-0000-4000-8000-000000000503', '00000000-0000-4000-8000-000000000303', 'extras', 'Extras', 0, null, 3);

insert into public.modifier_options (id, group_id, slug, label, action, component_id, max_quantity, is_default, sort_order) values
  ('00000000-0000-4000-8000-000000000511', '00000000-0000-4000-8000-000000000501', 'chicken', 'Grilled chicken', 'select', '00000000-0000-4000-8000-000000000403', 1, true, 1),
  ('00000000-0000-4000-8000-000000000512', '00000000-0000-4000-8000-000000000501', 'beef', 'Ground beef', 'select', '00000000-0000-4000-8000-000000000404', 1, false, 2),
  ('00000000-0000-4000-8000-000000000521', '00000000-0000-4000-8000-000000000502', 'no-rice', 'No rice', 'remove', '00000000-0000-4000-8000-000000000401', 1, false, 1),
  ('00000000-0000-4000-8000-000000000522', '00000000-0000-4000-8000-000000000502', 'no-cheese', 'No cheese', 'remove', '00000000-0000-4000-8000-000000000405', 1, false, 2),
  ('00000000-0000-4000-8000-000000000523', '00000000-0000-4000-8000-000000000502', 'no-corn-chips', 'No corn chips', 'remove', '00000000-0000-4000-8000-000000000407', 1, false, 3),
  ('00000000-0000-4000-8000-000000000531', '00000000-0000-4000-8000-000000000503', 'extra-chicken', 'Extra chicken', 'add', '00000000-0000-4000-8000-000000000403', 2, false, 1),
  ('00000000-0000-4000-8000-000000000532', '00000000-0000-4000-8000-000000000503', 'add-guacamole', 'Guacamole', 'add', '00000000-0000-4000-8000-000000000408', 1, false, 2);

insert into public.menu_configurations (id, variant_id, label, is_standard) values
  ('00000000-0000-4000-8000-000000000601', '00000000-0000-4000-8000-000000000303', 'Regular bowl, grilled chicken', true),
  ('00000000-0000-4000-8000-000000000602', '00000000-0000-4000-8000-000000000303', 'Regular bowl, ground beef', false);

insert into public.menu_configuration_options (configuration_id, option_id) values
  ('00000000-0000-4000-8000-000000000601', '00000000-0000-4000-8000-000000000511'),
  ('00000000-0000-4000-8000-000000000602', '00000000-0000-4000-8000-000000000512');

-- Anchor builds (absolute values) and option deltas.
insert into public.nutrition_profiles (
  menu_configuration_id, modifier_option_id, basis, serving_quantity, serving_unit,
  energy_kj, energy_kcal, protein_g, carbohydrate_g, sugars_g, fat_total_g, fat_saturated_g, fibre_g, sodium_mg,
  source_document_id, source_locator, verification_status, derivation
) values
  ('00000000-0000-4000-8000-000000000601', null, 'per_serving', 455, 'g',
   2760, 660, 44.0, 74.0, 3.5, 20.5, 8.0, 6.3, 1450,
   '00000000-0000-4000-8000-000000000102', 'sample: bowl chicken', 'official', null),
  ('00000000-0000-4000-8000-000000000602', null, 'per_serving', 455, 'g',
   2990, 715, 32.0, 77.0, 4.2, 30.5, 13.5, 7.2, 1520,
   '00000000-0000-4000-8000-000000000102', 'sample: bowl beef', 'official', null),
  (null, '00000000-0000-4000-8000-000000000521', 'delta', null, null,
   -880, -210, -4.0, -45.0, -0.2, -2.5, -0.5, -0.8, -310,
   '00000000-0000-4000-8000-000000000102', 'sample: rice portion', 'estimated',
   '{"method": "portion_from_extras_table", "note": "Sample estimate for local testing."}'),
  (null, '00000000-0000-4000-8000-000000000522', 'delta', null, null,
   -500, -120, -7.5, -0.3, -0.1, -9.9, -6.3, 0, -190,
   '00000000-0000-4000-8000-000000000102', 'sample: cheese portion', 'estimated',
   '{"method": "portion_from_extras_table", "note": "Sample estimate for local testing."}'),
  (null, '00000000-0000-4000-8000-000000000523', 'delta', null, null,
   -326, -78, -1.0, -9.0, -0.1, -4.2, -0.5, -0.8, -60,
   '00000000-0000-4000-8000-000000000102', 'sample: corn chip portion', 'official', null),
  (null, '00000000-0000-4000-8000-000000000531', 'delta', null, null,
   604, 144, 24.0, 1.2, 0.5, 5.0, 1.4, 0, 410,
   '00000000-0000-4000-8000-000000000102', 'sample: extra chicken 100 g', 'official', null),
  (null, '00000000-0000-4000-8000-000000000532', 'delta', null, null,
   526, 126, 1.4, 1.9, 0.5, 12.0, 2.5, 4.0, 150,
   '00000000-0000-4000-8000-000000000102', 'sample: guacamole 70 g', 'official', null);

-- Prices at the sample location (cents).
insert into public.price_observations (
  menu_item_variant_id, modifier_option_id, vendor_id, vendor_location_id, channel, price_cents,
  first_seen_at, last_seen_at, source_document_id, verification_status
) values
  ('00000000-0000-4000-8000-000000000303', null, '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000211',
   'online_pickup', 1690, '2026-11-01', '2026-11-29', '00000000-0000-4000-8000-000000000102', 'manually_collected'),
  (null, '00000000-0000-4000-8000-000000000512', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000211',
   'online_pickup', 100, '2026-11-01', '2026-11-29', '00000000-0000-4000-8000-000000000102', 'manually_collected'),
  (null, '00000000-0000-4000-8000-000000000531', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000211',
   'online_pickup', 450, '2026-11-01', '2026-11-29', '00000000-0000-4000-8000-000000000102', 'manually_collected'),
  (null, '00000000-0000-4000-8000-000000000532', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000211',
   'online_pickup', 300, '2026-11-01', '2026-11-29', '00000000-0000-4000-8000-000000000102', 'manually_collected'),
  (null, '00000000-0000-4000-8000-000000000521', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000211',
   'online_pickup', 0, '2026-11-01', '2026-11-29', '00000000-0000-4000-8000-000000000102', 'manually_collected');

-- A sample packaged product ----------------------------------------------------

insert into public.brands (id, slug, name, is_sample) values
  ('00000000-0000-4000-8000-000000000701', 'sample-dairy-co', 'Sample Dairy Co', true);

insert into public.product_categories (id, parent_id, slug, name) values
  ('00000000-0000-4000-8000-000000000711', null, 'dairy', 'Dairy'),
  ('00000000-0000-4000-8000-000000000712', '00000000-0000-4000-8000-000000000711', 'high-protein-yoghurt', 'High-protein yoghurt');

insert into public.products (id, brand_id, category_id, slug, name, flavour, is_sample) values
  ('00000000-0000-4000-8000-000000000721', '00000000-0000-4000-8000-000000000701',
   '00000000-0000-4000-8000-000000000712', 'sample-protein-yoghurt-vanilla', 'Protein Yoghurt', 'Vanilla', true);

insert into public.product_variants (id, product_id, slug, pack_description, units_per_pack, unit_quantity, unit_measure,
                                     serving_quantity, serving_unit, servings_per_pack) values
  ('00000000-0000-4000-8000-000000000731', '00000000-0000-4000-8000-000000000721',
   'sample-protein-yoghurt-vanilla-170g', '170 g tub', 1, 170, 'g', 170, 'g', 1),
  ('00000000-0000-4000-8000-000000000732', '00000000-0000-4000-8000-000000000721',
   'sample-protein-yoghurt-vanilla-4x160g', '4 × 160 g', 4, 160, 'g', 160, 'g', 4);

insert into public.nutrition_profiles (
  product_id, basis, serving_quantity, serving_unit,
  energy_kj, energy_kcal, protein_g, carbohydrate_g, sugars_g, fat_total_g, fat_saturated_g, fibre_g, sodium_mg,
  source_document_id, source_locator, verification_status
) values
  ('00000000-0000-4000-8000-000000000721', 'per_100g', null, null,
   290, 69, 9.4, 5.3, 4.1, 0.2, 0.1, null, 45,
   '00000000-0000-4000-8000-000000000102', 'sample: yoghurt panel', 'official');

insert into public.price_observations (
  product_variant_id, vendor_id, vendor_location_id, channel, price_cents,
  first_seen_at, last_seen_at, source_document_id, verification_status
) values
  ('00000000-0000-4000-8000-000000000731', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000212',
   'in_store', 250, '2026-11-01', '2026-11-29', '00000000-0000-4000-8000-000000000102', 'manually_collected'),
  ('00000000-0000-4000-8000-000000000732', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000212',
   'in_store', 750, '2026-11-01', '2026-11-29', '00000000-0000-4000-8000-000000000102', 'manually_collected');
