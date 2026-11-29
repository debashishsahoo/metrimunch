-- Who sells or makes things: restaurant chains, retailers, and brands.

create type public.vendor_type as enum ('restaurant_chain', 'supermarket', 'liquor_retailer', 'convenience');

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(name) between 1 and 120),
  vendor_type public.vendor_type not null,
  website_url text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.vendors is 'Restaurant chains and retailers. is_sample marks local fixture data that must never ship.';

create table public.vendor_locations (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  name text not null,
  external_store_id text,
  suburb text,
  state text check (state in ('NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT')),
  postcode text check (postcode ~ '^\d{4}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vendor_id, external_store_id)
);

create index vendor_locations_vendor_id_idx on public.vendor_locations (vendor_id);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(name) between 1 and 120),
  website_url text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger vendors_set_updated_at before update on public.vendors
  for each row execute function private.set_updated_at();
create trigger vendor_locations_set_updated_at before update on public.vendor_locations
  for each row execute function private.set_updated_at();
create trigger brands_set_updated_at before update on public.brands
  for each row execute function private.set_updated_at();

-- Catalog data is public to read. Writes only happen through the service role (ingestion).
alter table public.vendors enable row level security;
alter table public.vendor_locations enable row level security;
alter table public.brands enable row level security;

create policy "Vendors are publicly readable" on public.vendors
  for select to anon, authenticated using (true);
create policy "Vendor locations are publicly readable" on public.vendor_locations
  for select to anon, authenticated using (true);
create policy "Brands are publicly readable" on public.brands
  for select to anon, authenticated using (true);

revoke all on public.vendors, public.vendor_locations, public.brands from anon, authenticated;
grant select on public.vendors, public.vendor_locations, public.brands to anon, authenticated;
