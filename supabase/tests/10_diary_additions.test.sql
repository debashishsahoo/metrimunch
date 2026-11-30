-- The diary additions: published kcal is kept, saved meal items carry a
-- name, and the upserts guest migration relies on can't touch anyone else's rows.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values
  ('30000000-0000-4000-8000-00000000000a', 'casey@example.test'),
  ('30000000-0000-4000-8000-00000000000b', 'devon@example.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "30000000-0000-4000-8000-00000000000a", "role": "authenticated"}', true);

insert into public.diary_entries (id, user_id, entry_date, meal_slot, item_name, quantity,
                                  energy_kj, energy_kcal, protein_g, snapshot_verification, snapshot_is_complete)
values ('30000000-0000-4000-8000-0000000000d1', '30000000-0000-4000-8000-00000000000a', '2026-12-01', 'lunch',
        'Burrito Bowl', 1, 2760, 659, 43.8, 'official', true);

select is(
  (select energy_kcal from public.diary_entries where id = '30000000-0000-4000-8000-0000000000d1'),
  659::numeric,
  'the published kcal is stored alongside kJ'
);

select throws_ok(
  $$ update public.diary_entries set energy_kcal = -1 where id = '30000000-0000-4000-8000-0000000000d1' $$,
  '23514', null, 'kcal cannot be negative'
);

insert into public.saved_meals (id, user_id, name)
values ('30000000-0000-4000-8000-0000000000e1', '30000000-0000-4000-8000-00000000000a', 'Usual lunch');
insert into public.custom_foods (id, user_id, name, serving_quantity, serving_unit)
values ('30000000-0000-4000-8000-0000000000f1', '30000000-0000-4000-8000-00000000000a', 'Oats', 40, 'g');

select throws_ok(
  $$ insert into public.saved_meal_items (saved_meal_id, user_id, custom_food_id, item_name, quantity)
     values ('30000000-0000-4000-8000-0000000000e1', '30000000-0000-4000-8000-00000000000a',
             '30000000-0000-4000-8000-0000000000f1', '', 1) $$,
  '23514', 'new row for relation "saved_meal_items" violates check constraint "saved_meal_items_item_name_check"',
  'a saved meal item needs a name'
);

-- Devon signs in and replays a guest migration that happens to reuse Casey's ids.
select set_config('request.jwt.claims', '{"sub": "30000000-0000-4000-8000-00000000000b", "role": "authenticated"}', true);

select throws_ok(
  $$ insert into public.diary_entries (id, user_id, entry_date, meal_slot, item_name, quantity, snapshot_verification, snapshot_is_complete)
     values ('30000000-0000-4000-8000-0000000000d1', '30000000-0000-4000-8000-00000000000b', '2026-12-01', 'lunch', 'Overwrite', 1, 'estimated', false)
     on conflict (id) do update set item_name = excluded.item_name, user_id = excluded.user_id $$,
  '42501', null, 'an upsert cannot take over someone else''s diary entry'
);

insert into public.custom_foods (id, user_id, name, serving_quantity, serving_unit)
values ('30000000-0000-4000-8000-0000000000f2', '30000000-0000-4000-8000-00000000000b', 'Toast', 60, 'g');

select throws_ok(
  $$ insert into public.saved_meal_items (saved_meal_id, user_id, custom_food_id, item_name, quantity)
     values ('30000000-0000-4000-8000-0000000000e1', '30000000-0000-4000-8000-00000000000b',
             '30000000-0000-4000-8000-0000000000f2', 'Sneaked in', 1) $$,
  '23503', null, 'items can only be added to your own saved meals'
);

select is((select count(*) from public.saved_meals), 0::bigint, 'Devon cannot see Casey''s saved meals');

select set_config('request.jwt.claims', '{"sub": "30000000-0000-4000-8000-00000000000a", "role": "authenticated"}', true);
select is(
  (select item_name from public.diary_entries where id = '30000000-0000-4000-8000-0000000000d1'),
  'Burrito Bowl',
  'Casey''s entry is untouched'
);

select * from finish();
rollback;
