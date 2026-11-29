-- Re-seeing a price extends its period; a new price starts a new row.
-- Nothing is ever overwritten.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create temporary table ctx as select
  '00000000-0000-4000-8000-000000000731'::uuid as variant,
  '00000000-0000-4000-8000-000000000202'::uuid as vendor,
  '00000000-0000-4000-8000-000000000212'::uuid as location,
  '00000000-0000-4000-8000-000000000102'::uuid as doc;

create temporary table before_count as
  select count(*) as n from public.price_observations p, ctx where p.product_variant_id = ctx.variant;

create temporary table first_call as
  select public.record_price_observation('product_variant_id', variant, vendor, location, 'in_store',
    250, false, null, doc, 'manually_collected', '2026-12-10'::timestamptz) as id
  from ctx;

select is(
  (select count(*) from public.price_observations p, ctx where p.product_variant_id = ctx.variant),
  (select n from before_count),
  'an unchanged price does not add a row'
);

select is(
  (select last_seen_at from public.price_observations where id = (select id from first_call)),
  '2026-12-10'::timestamptz,
  'an unchanged price extends last_seen_at'
);

select public.record_price_observation('product_variant_id', variant, vendor, location, 'in_store',
  275, false, null, doc, 'manually_collected', '2027-01-05'::timestamptz)
from ctx;

select is(
  (select count(*) from public.price_observations p, ctx where p.product_variant_id = ctx.variant),
  (select n + 1 from before_count),
  'a changed price adds a new row'
);

select is(
  (select price_cents from public.price_observations where id = (select id from first_call)),
  250,
  'the previous price is preserved in history'
);

select is(
  (select price_cents from public.current_prices c, ctx
   where c.product_variant_id = ctx.variant and c.vendor_location_id = ctx.location and c.channel = 'in_store'),
  275,
  'current_prices shows the latest price'
);

select public.record_price_observation('product_variant_id', variant, vendor, location, 'in_store',
  225, true, 'Half price week', doc, 'manually_collected', '2027-01-12'::timestamptz)
from ctx;

select is(
  (select is_promotion from public.current_prices c, ctx
   where c.product_variant_id = ctx.variant and c.vendor_location_id = ctx.location and c.channel = 'in_store'),
  true,
  'a promotional price is recorded as its own period'
);

select throws_ok(
  $$ select public.record_price_observation('vendor_id', gen_random_uuid(), gen_random_uuid(), null,
       'in_store', 100, false, null, gen_random_uuid(), 'estimated') $$,
  'P0001', null, 'unknown subject columns are rejected'
);

select * from finish();
rollback;
