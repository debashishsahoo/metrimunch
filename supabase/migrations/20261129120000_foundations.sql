-- Shared building blocks: the private helper schema, enums used across
-- several tables, and small trigger functions.

create schema if not exists private;
comment on schema private is 'Helpers used by policies and triggers. Not exposed through the Data API.';

grant usage on schema private to anon, authenticated, service_role;

-- True when the caller's JWT carries app_metadata.role = 'admin'.
-- app_metadata can only be written with the service role, so users cannot grant this to themselves.
create function private.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

grant execute on function private.is_admin() to anon, authenticated, service_role;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- How much a value can be trusted. Used for nutrition, prices and diary snapshots.
create type public.verification_status as enum (
  'official',            -- published by the restaurant, retailer or manufacturer
  'official_derived',    -- exact arithmetic on official values (e.g. difference of two official rows)
  'third_party',         -- another database, e.g. Open Food Facts
  'manually_collected',  -- recorded by hand from a named store, listing or receipt
  'manually_verified',   -- checked by hand against the official source
  'estimated',           -- calculated with an assumption; always shown with its method
  'unverified'           -- collected but not yet checked
);

create type public.serving_unit as enum ('g', 'ml', 'each');

create type public.catalog_status as enum ('active', 'discontinued');

create type public.issue_severity as enum ('error', 'warning', 'info');
