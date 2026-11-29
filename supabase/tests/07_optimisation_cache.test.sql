-- Cached optimisation results disappear as soon as their inputs change.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create temporary table ctx as select
  '00000000-0000-4000-8000-000000000303'::uuid as variant,
  '00000000-0000-4000-8000-000000000531'::uuid as extra_chicken,
  '00000000-0000-4000-8000-000000000201'::uuid as vendor,
  '00000000-0000-4000-8000-000000000211'::uuid as location,
  '00000000-0000-4000-8000-000000000102'::uuid as doc;

create temporary table v0 as
  select data_version from public.menu_item_variants where id = (select variant from ctx);

create function pg_temp.cache_result() returns void language sql as $$
  insert into public.optimisation_results (menu_item_variant_id, vendor_location_id, data_version, engine_version,
                                           objective, constraints, constraints_hash, result)
  select ctx.variant, ctx.location, v.data_version, 'test', 'max_protein_per_dollar', '{}',
         repeat('a', 64), '{}'
  from ctx, public.menu_item_variants v where v.id = ctx.variant;
$$;

select pg_temp.cache_result();

-- Seeing the same extra-chicken price again must not invalidate anything.
select public.record_price_observation('modifier_option_id', extra_chicken, vendor, location, 'online_pickup',
  450, false, null, doc, 'manually_collected', '2026-12-01'::timestamptz)
from ctx;

select is(
  (select data_version from public.menu_item_variants where id = (select variant from ctx)),
  (select data_version from v0),
  're-seeing an unchanged price keeps the data version'
);
select is((select count(*) from public.optimisation_results), 1::bigint, 'and keeps the cached result');

-- A real price change invalidates.
select public.record_price_observation('modifier_option_id', extra_chicken, vendor, location, 'online_pickup',
  500, false, null, doc, 'manually_collected', '2026-12-02'::timestamptz)
from ctx;

select is(
  (select data_version from public.menu_item_variants where id = (select variant from ctx)),
  (select data_version + 1 from v0),
  'a modifier price change bumps the variant data version'
);
select is((select count(*) from public.optimisation_results), 0::bigint, 'and removes cached results');

-- So does a nutrition change. Ingestion closes the current row, then inserts its replacement.
select pg_temp.cache_result();

update public.nutrition_profiles set valid_to = now()
where modifier_option_id = (select extra_chicken from ctx) and valid_to is null;

select is((select count(*) from public.optimisation_results), 0::bigint, 'closing a nutrition row removes cached results');

select pg_temp.cache_result();

insert into public.nutrition_profiles (modifier_option_id, basis, energy_kj, protein_g, source_document_id, verification_status)
select extra_chicken, 'delta', 610, 24.5, doc, 'official' from ctx;

select is((select count(*) from public.optimisation_results), 0::bigint, 'a new nutrition row removes cached results');

-- And a change to the menu structure.
select pg_temp.cache_result();
delete from public.modifier_options where id = '00000000-0000-4000-8000-000000000532';
select is((select count(*) from public.optimisation_results), 0::bigint, 'removing an option removes cached results');

select * from finish();
rollback;
