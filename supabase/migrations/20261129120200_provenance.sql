-- Where every value comes from. Each nutrition row and price observation
-- points at a source document, and each document belongs to a registered source.

create type public.source_type as enum (
  'official_pdf',
  'official_webpage',
  'official_ordering',
  'retailer_listing',
  'manufacturer',
  'licensed_database',
  'community_database',
  'manual_entry',
  'sample_fixture'
);

create type public.access_method as enum ('api', 'document_download', 'html_scrape', 'browser_automation', 'manual');

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  source_type public.source_type not null,
  vendor_id uuid references public.vendors (id) on delete set null,
  brand_id uuid references public.brands (id) on delete set null,
  homepage_url text,
  access_method public.access_method not null,
  -- The access review: automated collection is refused unless this is true.
  access_allowed boolean not null default false,
  terms_url text,
  terms_reviewed_at timestamptz,
  robots_checked_at timestamptz,
  access_notes text,
  attribution text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not access_allowed or access_method = 'manual' or terms_reviewed_at is not null),
  -- Sample fixtures can never be mistaken for real sources, and vice versa.
  check ((source_type = 'sample_fixture') = is_sample)
);

comment on column public.sources.access_allowed is
  'Set only after the terms and robots.txt have been reviewed; ingestion adapters refuse to run otherwise.';

create table public.source_documents (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id) on delete restrict,
  url text,
  title text,
  region text not null default 'AU',
  -- The date the document says it is current at, read from its own text where possible.
  effective_date date,
  retrieved_at timestamptz not null default now(),
  sha256 text check (sha256 ~ '^[0-9a-f]{64}$'),
  page_count integer check (page_count > 0),
  is_current boolean not null default true,
  superseded_by uuid references public.source_documents (id),
  notes text,
  created_at timestamptz not null default now(),
  unique (source_id, sha256)
);

create index source_documents_source_id_idx on public.source_documents (source_id);

create trigger sources_set_updated_at before update on public.sources
  for each row execute function private.set_updated_at();

alter table public.sources enable row level security;
alter table public.source_documents enable row level security;

create policy "Sources are publicly readable" on public.sources
  for select to anon, authenticated using (true);
create policy "Source documents are publicly readable" on public.source_documents
  for select to anon, authenticated using (true);

revoke all on public.sources, public.source_documents from anon, authenticated;
grant select on public.sources, public.source_documents to anon, authenticated;
