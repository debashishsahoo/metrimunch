-- The catalog is public to read and closed to writes from the API.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values ('10000000-0000-4000-8000-000000000001', 'reader@example.test');

set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select ok((select count(*) from public.vendors) > 0, 'anonymous visitors can browse vendors');
select ok((select count(*) from public.current_prices) > 0, 'anonymous visitors can see current prices');
select throws_ok(
  $$ insert into public.vendors (slug, name, vendor_type) values ('hacked', 'Hacked', 'supermarket') $$,
  '42501', null, 'anonymous visitors cannot add vendors'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "10000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);

select ok((select count(*) from public.menu_items) > 0, 'signed-in users can browse menu items');
select throws_ok(
  $$ update public.nutrition_profiles set protein_g = 99 $$,
  '42501', null, 'signed-in users cannot edit nutrition data'
);

select * from finish();
rollback;
