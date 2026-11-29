-- The database refuses nutrition rows that are structurally impossible.
-- These are the last line of defence behind the ingestion validators.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Shorthand for the sample source document and subjects from the seed.
create temporary table ids as select
  '00000000-0000-4000-8000-000000000102'::uuid as doc,
  '00000000-0000-4000-8000-000000000721'::uuid as product,
  -- "Ground beef" filling: has no nutrition row in the seed yet.
  '00000000-0000-4000-8000-000000000512'::uuid as option;

select lives_ok(
  $$ insert into public.nutrition_profiles (product_id, basis, energy_kj, protein_g, source_document_id, verification_status, source_locator)
     select product, 'per_serving', 500, 10, doc, 'third_party', 'test' from ids $$,
  'a well-formed profile is accepted'
);

select throws_ok(
  $$ insert into public.nutrition_profiles (product_id, modifier_option_id, basis, source_document_id, verification_status)
     select product, option, 'per_serving', doc, 'official' from ids $$,
  '23514', null, 'a profile cannot belong to two subjects'
);

select throws_ok(
  $$ insert into public.nutrition_profiles (product_id, basis, energy_kj, source_document_id, verification_status)
     select product, 'delta', -100, doc, 'official' from ids $$,
  '23514', null, 'only modifier options can carry delta values'
);

select throws_ok(
  $$ insert into public.nutrition_profiles (product_id, basis, energy_kj, source_document_id, verification_status)
     select product, 'per_serving', -5, doc, 'official' from ids $$,
  '23514', null, 'absolute energy cannot be negative'
);

select throws_ok(
  $$ insert into public.nutrition_profiles (product_id, basis, carbohydrate_g, sugars_g, source_document_id, verification_status)
     select product, 'per_serving', 10, 12, doc, 'official' from ids $$,
  '23514', null, 'sugars cannot exceed total carbohydrate'
);

-- The Zambrero April 2026 guide misprints one per-100 g energy as 1976 kcal (≈ 8268 kJ).
select throws_ok(
  $$ insert into public.nutrition_profiles (product_id, basis, energy_kj, energy_kcal, source_document_id, verification_status)
     select product, 'per_100g', 8268, 1976, doc, 'official' from ids $$,
  '23514', null, 'per-100 g energy above any real food is rejected'
);

select throws_ok(
  $$ insert into public.nutrition_profiles (product_id, basis, energy_kj, source_document_id, verification_status)
     select product, 'per_serving', 400, doc, 'estimated' from ids $$,
  '23514', null, 'an estimate must say how it was derived'
);

select lives_ok(
  $$ insert into public.nutrition_profiles (modifier_option_id, basis, energy_kj, protein_g, source_document_id, verification_status, derivation)
     select option, 'delta', -300, -2, doc, 'estimated', '{"method": "test"}' from ids $$,
  'a negative delta with an explained derivation is accepted for a modifier'
);

select * from finish();
rollback;
