-- Schema-wide security guarantees. These catch a new table or view that
-- forgets RLS or accidentally grants writes to the public API roles.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0::bigint,
  'every table in public has row-level security enabled'
);

select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'v'
     and not coalesce('security_invoker=true' = any (c.reloptions), false)),
  0::bigint,
  'every view in public runs with the caller''s permissions (security_invoker)'
);

select is(
  (select count(*) from information_schema.role_table_grants
   where table_schema = 'public' and grantee = 'anon'
     and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')),
  0::bigint,
  'anonymous visitors cannot write to any table'
);

select is(
  (select count(*) from information_schema.role_table_grants
   where table_schema = 'public' and grantee = 'authenticated'
     and privilege_type in ('INSERT', 'DELETE', 'TRUNCATE')
     and table_name not in ('daily_targets', 'custom_foods', 'saved_meals', 'saved_meal_items',
                            'diary_entries', 'favourites')),
  0::bigint,
  'signed-in users can only insert or delete rows in their own data tables'
);

select ok(
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'record_price_observation'
      and (has_function_privilege('anon', p.oid, 'execute')
           or has_function_privilege('authenticated', p.oid, 'execute'))
  ),
  'only the ingestion service can record prices'
);

select throws_ok(
  $$ insert into public.sources (slug, name, source_type, access_method, is_sample)
     values ('pretend-real', 'Pretend real', 'official_pdf', 'manual', true) $$,
  '23514',
  null,
  'a real source cannot be flagged as sample data'
);

select * from finish();
rollback;
