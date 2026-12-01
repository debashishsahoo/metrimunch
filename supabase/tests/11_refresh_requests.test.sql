-- Refresh requests and sync checks: admins only, and a request can only be
-- made pending or cancelled from the app; the job (service role) handles it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_app_meta_data) values
  ('40000000-0000-4000-8000-00000000000a', 'admin@example.test', '{"role": "admin"}'),
  ('40000000-0000-4000-8000-00000000000b', 'member@example.test', '{}');

insert into public.sources (id, slug, name, source_type, access_method, access_allowed)
values ('40000000-0000-4000-8000-0000000000c1', 'test-refresh-source', 'Test source', 'manual_entry', 'manual', true);
insert into public.sync_checks (trigger) values ('schedule');

-- A signed-in member who isn't an admin.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "40000000-0000-4000-8000-00000000000b", "role": "authenticated", "app_metadata": {}}', true);

select throws_ok(
  $$ insert into public.refresh_requests (source_id) values ('40000000-0000-4000-8000-0000000000c1') $$,
  '42501', null, 'members cannot request refreshes'
);
select is((select count(*) from public.sync_checks), 0::bigint, 'members cannot see sync checks');

-- An admin.
select set_config('request.jwt.claims',
  '{"sub": "40000000-0000-4000-8000-00000000000a", "role": "authenticated", "app_metadata": {"role": "admin"}}', true);

insert into public.refresh_requests (source_id, note)
values ('40000000-0000-4000-8000-0000000000c1', 'New guide out');

select is(
  (select requested_by from public.refresh_requests where source_id = '40000000-0000-4000-8000-0000000000c1'),
  '40000000-0000-4000-8000-00000000000a'::uuid,
  'the request is recorded against the admin who made it'
);
select throws_ok(
  $$ insert into public.refresh_requests (source_id) values ('40000000-0000-4000-8000-0000000000c1') $$,
  '23505', null, 'only one pending request per source'
);
select throws_ok(
  $$ insert into public.refresh_requests (source_id, requested_by)
     values ('40000000-0000-4000-8000-0000000000c1', '40000000-0000-4000-8000-00000000000b') $$,
  '42501', null, 'a request cannot be made in someone else''s name'
);
select throws_ok(
  $$ update public.refresh_requests set status = 'handled', handled_at = now()
     where source_id = '40000000-0000-4000-8000-0000000000c1' $$,
  '42501', null, 'admins cannot mark a request handled; only the job does'
);

update public.refresh_requests set status = 'cancelled', handled_at = now()
where source_id = '40000000-0000-4000-8000-0000000000c1';
select is(
  (select status::text from public.refresh_requests where source_id = '40000000-0000-4000-8000-0000000000c1'),
  'cancelled',
  'admins can cancel a pending request'
);
select ok((select count(*) from public.sync_checks) >= 1, 'admins can see sync checks');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok($$ select count(*) from public.refresh_requests $$, '42501', null,
  'anonymous visitors have no access to refresh requests');

select * from finish();
rollback;
