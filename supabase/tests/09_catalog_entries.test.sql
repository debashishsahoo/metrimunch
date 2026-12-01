-- catalog_entries arithmetic, checked against hand calculations on the sample seed.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create temporary view entry as
  select * from public.catalog_entries;

-- Vanilla yoghurt, 170 g tub: 9.4 g protein per 100 g, $2.50.
select is(round((select protein_g from entry where slug = 'sample-protein-yoghurt-vanilla-170g'), 2), 15.98::numeric,
  'per-100 g protein is scaled to the 170 g serving');
select is((select nutrition_is_scaled from entry where slug = 'sample-protein-yoghurt-vanilla-170g'), true,
  'scaled nutrition is flagged');
select is(round((select protein_per_dollar from entry where slug = 'sample-protein-yoghurt-vanilla-170g'), 3), 6.392::numeric,
  'protein per dollar = 15.98 g / $2.50');
select is(round((select unit_price_cents from entry where slug = 'sample-protein-yoghurt-vanilla-170g'), 2), 147.06::numeric,
  'unit price = 250 c / 170 g × 100');
select is((select price_cents from entry where slug = 'sample-protein-yoghurt-vanilla-170g'), 250,
  'the current price is used, not the older $2.75 observation');

-- Four-bar pack: $12.00 for four 60 g serves.
select is((select price_per_serving_cents from entry where slug = 'sample-protein-bar-peanut-caramel-4x60g'), 300::numeric,
  'a multipack price is divided by its servings');
select is(round((select cost_per_10g_protein_cents from entry where slug = 'sample-protein-bar-peanut-caramel-4x60g'), 1), 151.5::numeric,
  'cost per 10 g protein = 300 c / 19.8 g × 10');

-- Restaurant item: Chicken Laksa, 38 g protein, $18.50.
select is(round((select protein_per_dollar from entry where slug = 'chicken-laksa'), 3), 2.054::numeric,
  'restaurant protein per dollar uses the standard build and current price');
select is((select kind::text from entry where slug = 'chicken-laksa'), 'restaurant', 'restaurant items are typed');

-- Hazy IPA publishes no nutrition.
select ok((select energy_kcal is null and protein_per_dollar is null and nutrition_status is null
           from entry where slug = 'sample-hazy-ipa-440ml'),
  'missing nutrition stays NULL, and so do metrics built on it');
select is((select standard_drinks from entry where slug = 'sample-hazy-ipa-440ml'), 2.3::numeric,
  'standard drinks come from the label when printed');

set local role anon;
select is(
  (select count(*) from public.catalog_entries where maker_name like 'Sample %' and not is_sample),
  0::bigint,
  'anonymous visitors can read the catalog, and entries from sample vendors are flagged as sample'
);

select * from finish();
rollback;
