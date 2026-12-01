-- Ingestion internals are visible to admins only, and even admins cannot
-- create runs or schedules through the API: that is the ingestion job's role.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values
  ('30000000-0000-4000-8000-000000000001', 'member@example.test'),
  ('30000000-0000-4000-8000-000000000002', 'admin@example.test');

insert into public.ingestion_runs (id, source_id, trigger, status, finished_at)
values ('30000000-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-000000000101', 'manual', 'failed', now());

insert into public.data_quality_issues (id, run_id, issue_code, severity, message)
values ('30000000-0000-4000-8000-0000000000bb', '30000000-0000-4000-8000-0000000000aa',
        'energy_mismatch', 'error', 'kJ and kcal disagree');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated", "app_metadata": {}}', true);

select is((select count(*) from public.ingestion_runs), 0::bigint, 'regular users cannot see ingestion runs');
select is((select count(*) from public.data_quality_issues), 0::bigint, 'regular users cannot see data-quality issues');

update public.data_quality_issues set status = 'resolved' where id = '30000000-0000-4000-8000-0000000000bb';

select set_config('request.jwt.claims',
  '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated", "app_metadata": {"role": "admin"}}', true);

select is(
  (select count(*) from public.ingestion_runs where id = '30000000-0000-4000-8000-0000000000aa'),
  1::bigint,
  'admins can see ingestion runs'
);
select is(
  (select status::text from public.data_quality_issues where id = '30000000-0000-4000-8000-0000000000bb'),
  'open',
  'a regular user''s attempt to resolve an issue had no effect'
);

update public.data_quality_issues set status = 'resolved', resolution_note = 'Checked against the PDF'
where id = '30000000-0000-4000-8000-0000000000bb';

select is(
  (select status::text from public.data_quality_issues where id = '30000000-0000-4000-8000-0000000000bb'),
  'resolved',
  'admins can resolve data-quality issues'
);

select throws_ok(
  $$ insert into public.ingestion_runs (source_id, trigger) values ('00000000-0000-4000-8000-000000000101', 'manual') $$,
  '42501', null, 'admins cannot fabricate ingestion runs through the API'
);

select throws_ok(
  $$ update public.data_quality_issues set message = 'rewritten' $$,
  '42501', null, 'admins can only change review fields, not the recorded issue'
);

select * from finish();
rollback;
