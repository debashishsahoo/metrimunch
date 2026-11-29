-- A user's diary, foods and meals are visible and editable by that user only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('20000000-0000-4000-8000-00000000000a', 'alex@example.test'),
  ('20000000-0000-4000-8000-00000000000b', 'blair@example.test');

select is(
  (select count(*) from public.profiles where id in ('20000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000b')),
  2::bigint,
  'a profile is created for each new account'
);

-- Alex adds a custom food and a diary entry.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-00000000000a", "role": "authenticated"}', true);

insert into public.custom_foods (id, user_id, name, serving_quantity, serving_unit, energy_kj, protein_g)
values ('20000000-0000-4000-8000-0000000000f1', '20000000-0000-4000-8000-00000000000a', 'Homemade oats', 250, 'g', 1300, 12);

insert into public.diary_entries (id, user_id, entry_date, meal_slot, custom_food_id, item_name, quantity,
                                  energy_kj, protein_g, snapshot_verification, snapshot_is_complete)
values ('20000000-0000-4000-8000-0000000000d1', '20000000-0000-4000-8000-00000000000a', '2026-11-29', 'breakfast',
        '20000000-0000-4000-8000-0000000000f1', 'Homemade oats', 1, 1300, 12, 'manually_collected', false);

select is((select count(*) from public.diary_entries), 1::bigint, 'Alex sees their own diary entry');

-- Blair signs in.
select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-00000000000b", "role": "authenticated"}', true);

select is((select count(*) from public.diary_entries), 0::bigint, 'Blair cannot see Alex''s diary');
select is((select count(*) from public.custom_foods), 0::bigint, 'Blair cannot see Alex''s custom foods');
select is((select count(*) from public.profiles), 1::bigint, 'Blair only sees their own profile');

update public.diary_entries set protein_g = 999 where id = '20000000-0000-4000-8000-0000000000d1';
delete from public.diary_entries where id = '20000000-0000-4000-8000-0000000000d1';

select throws_ok(
  $$ insert into public.diary_entries (user_id, entry_date, meal_slot, item_name, quantity, snapshot_verification, snapshot_is_complete)
     values ('20000000-0000-4000-8000-00000000000a', '2026-11-29', 'lunch', 'Planted entry', 1, 'estimated', false) $$,
  '42501', null, 'Blair cannot write into Alex''s diary'
);

select throws_ok(
  $$ insert into public.diary_entries (user_id, entry_date, meal_slot, custom_food_id, item_name, quantity, snapshot_verification, snapshot_is_complete)
     values ('20000000-0000-4000-8000-00000000000b', '2026-11-29', 'lunch', '20000000-0000-4000-8000-0000000000f1', 'Borrowed', 1, 'estimated', false) $$,
  '23503', null, 'Blair cannot reference Alex''s private custom food'
);

select throws_ok(
  $$ update public.profiles set id = '20000000-0000-4000-8000-00000000000a' $$,
  '42501', null, 'profile ids cannot be changed through the API'
);

-- Back to Alex: nothing Blair tried had any effect.
select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-00000000000a", "role": "authenticated"}', true);

select is(
  (select protein_g from public.diary_entries where id = '20000000-0000-4000-8000-0000000000d1'),
  12::numeric,
  'Alex''s entry was neither changed nor deleted by Blair'
);

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok($$ select count(*) from public.diary_entries $$, '42501', null,
  'anonymous visitors have no access to diaries');
select throws_ok($$ select count(*) from public.profiles $$, '42501', null,
  'anonymous visitors have no access to profiles');

select * from finish();
rollback;
