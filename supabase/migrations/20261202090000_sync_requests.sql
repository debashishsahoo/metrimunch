-- Asking for a refresh, and knowing the scheduled job is still running.
--
-- Admins ask for a source to be refreshed by adding a request here; the
-- scheduled job (GitHub Actions, which already holds the database secret)
-- picks it up on its next daily check. That keeps the GitHub token inside
-- GitHub instead of storing one in Supabase to trigger workflows directly.

create type public.refresh_request_status as enum ('pending', 'handled', 'cancelled');

create table public.refresh_requests (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id) on delete cascade,
  requested_by uuid default auth.uid() references auth.users (id) on delete set null,
  requested_at timestamptz not null default now(),
  note text check (length(note) <= 300),
  status public.refresh_request_status not null default 'pending',
  handled_at timestamptz,
  -- What the job did about it, in words ("Ran: 3 changed" or "Manual download needed").
  outcome text check (length(outcome) <= 300),
  check ((status = 'pending') = (handled_at is null))
);

-- One open request per source is enough; asking twice changes nothing.
create unique index refresh_requests_one_pending_per_source_idx
  on public.refresh_requests (source_id) where status = 'pending';

-- Every time the scheduled job looks for work, even when there's none. If
-- these stop, GitHub has probably paused the schedule (it does after 60
-- days without repository activity) and the admin page says so.
create table public.sync_checks (
  id bigint generated always as identity primary key,
  checked_at timestamptz not null default now(),
  trigger public.run_trigger not null,
  sources_due integer not null default 0 check (sources_due >= 0),
  sources_run integer not null default 0 check (sources_run >= 0),
  manual_due integer not null default 0 check (manual_due >= 0),
  failures integer not null default 0 check (failures >= 0)
);

create index sync_checks_checked_at_idx on public.sync_checks (checked_at desc);

alter table public.refresh_requests enable row level security;
alter table public.sync_checks enable row level security;

create policy "Admins can read refresh requests" on public.refresh_requests
  for select to authenticated using ((select private.is_admin()));
create policy "Admins can request refreshes" on public.refresh_requests
  for insert to authenticated
  with check ((select private.is_admin()) and requested_by = (select auth.uid()) and status = 'pending');
create policy "Admins can cancel refresh requests" on public.refresh_requests
  for update to authenticated
  using ((select private.is_admin()) and status = 'pending')
  with check ((select private.is_admin()) and status = 'cancelled');

create policy "Admins can read sync checks" on public.sync_checks
  for select to authenticated using ((select private.is_admin()));

revoke all on public.refresh_requests, public.sync_checks from anon, authenticated;
grant select, insert (source_id, note) on public.refresh_requests to authenticated;
grant update (status, handled_at) on public.refresh_requests to authenticated;
grant select on public.sync_checks to authenticated;
