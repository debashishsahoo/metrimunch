-- Ingestion runs, staging, data-quality review and refresh schedules.
-- These tables are internal: only admins can read them, and only the
-- service role (the ingestion job) can write most of them.

create type public.run_trigger as enum ('schedule', 'manual', 'admin_request');
create type public.run_status as enum ('running', 'succeeded', 'failed', 'skipped_unchanged');
create type public.staging_status as enum ('pending', 'valid', 'invalid', 'promoted', 'rejected');
create type public.review_status as enum ('open', 'accepted', 'rejected', 'resolved');

create table public.ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id) on delete restrict,
  trigger public.run_trigger not null,
  status public.run_status not null default 'running',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  source_document_id uuid references public.source_documents (id),
  records_checked integer not null default 0 check (records_checked >= 0),
  records_new integer not null default 0 check (records_new >= 0),
  records_changed integer not null default 0 check (records_changed >= 0),
  records_unchanged integer not null default 0 check (records_unchanged >= 0),
  records_rejected integer not null default 0 check (records_rejected >= 0),
  requests_made integer not null default 0 check (requests_made >= 0),
  error_summary text,
  triggered_by text,
  code_version text,
  check (finished_at is null or finished_at >= started_at),
  check ((status = 'running') = (finished_at is null))
);

-- Prevents two runs of the same source overlapping.
create unique index ingestion_runs_one_running_per_source_idx
  on public.ingestion_runs (source_id) where status = 'running';
create index ingestion_runs_source_started_idx on public.ingestion_runs (source_id, started_at desc);

create table public.ingestion_run_events (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.ingestion_runs (id) on delete cascade,
  severity public.issue_severity not null,
  message text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

create index ingestion_run_events_run_id_idx on public.ingestion_run_events (run_id);

create table public.staging_records (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.ingestion_runs (id) on delete cascade,
  record_type text not null,
  -- Stable identity for the record within its source, used to detect changes between runs.
  natural_key text not null,
  payload jsonb not null,
  status public.staging_status not null default 'pending',
  validation_errors jsonb not null default '[]'::jsonb,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (run_id, record_type, natural_key)
);

create table public.data_quality_issues (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.ingestion_runs (id) on delete set null,
  staging_record_id uuid references public.staging_records (id) on delete set null,
  entity_table text,
  entity_id uuid,
  issue_code text not null,
  severity public.issue_severity not null,
  message text not null,
  details jsonb,
  status public.review_status not null default 'open',
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now()
);

create index data_quality_issues_open_idx on public.data_quality_issues (severity, created_at desc)
  where status = 'open';

create table public.sync_schedules (
  source_id uuid primary key references public.sources (id) on delete cascade,
  enabled boolean not null default true,
  interval_days integer not null default 30 check (interval_days between 1 and 365),
  next_run_at timestamptz,
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  max_requests_per_run integer not null default 100 check (max_requests_per_run between 1 and 5000),
  min_delay_ms integer not null default 3000 check (min_delay_ms >= 0),
  max_retries integer not null default 3 check (max_retries between 0 and 10),
  notes text,
  updated_at timestamptz not null default now()
);

create trigger sync_schedules_set_updated_at before update on public.sync_schedules
  for each row execute function private.set_updated_at();

-- Link provenance columns created earlier to their runs.
alter table public.nutrition_profiles
  add constraint nutrition_profiles_ingestion_run_id_fkey
  foreign key (ingestion_run_id) references public.ingestion_runs (id) on delete set null;
alter table public.price_observations
  add constraint price_observations_ingestion_run_id_fkey
  foreign key (ingestion_run_id) references public.ingestion_runs (id) on delete set null;

alter table public.ingestion_runs enable row level security;
alter table public.ingestion_run_events enable row level security;
alter table public.staging_records enable row level security;
alter table public.data_quality_issues enable row level security;
alter table public.sync_schedules enable row level security;

create policy "Admins can read ingestion runs" on public.ingestion_runs
  for select to authenticated using ((select private.is_admin()));
create policy "Admins can read ingestion events" on public.ingestion_run_events
  for select to authenticated using ((select private.is_admin()));
create policy "Admins can read staging records" on public.staging_records
  for select to authenticated using ((select private.is_admin()));
create policy "Admins can review staging records" on public.staging_records
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins can read data-quality issues" on public.data_quality_issues
  for select to authenticated using ((select private.is_admin()));
create policy "Admins can review data-quality issues" on public.data_quality_issues
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins can read sync schedules" on public.sync_schedules
  for select to authenticated using ((select private.is_admin()));
create policy "Admins can change sync schedules" on public.sync_schedules
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

revoke all on public.ingestion_runs, public.ingestion_run_events, public.staging_records,
  public.data_quality_issues, public.sync_schedules from anon, authenticated;
grant select on public.ingestion_runs, public.ingestion_run_events to authenticated;
grant select, update (status, reviewed_at, reviewed_by) on public.staging_records to authenticated;
grant select, update (status, resolved_at, resolved_by, resolution_note) on public.data_quality_issues to authenticated;
grant select, update (enabled, interval_days, next_run_at, max_requests_per_run, min_delay_ms, max_retries, notes)
  on public.sync_schedules to authenticated;
