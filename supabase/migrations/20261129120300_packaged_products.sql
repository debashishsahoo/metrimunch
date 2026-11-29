-- Packaged groceries and drinks.
--
-- products          one formulation (brand + name + flavour); nutrition attaches here
-- product_variants  one sellable pack of that formulation; prices attach here
--
-- Splitting them means a 160 g tub and a 4 × 160 g pack share one nutrition
-- panel but keep separate prices, and two similarly named products never merge.

create type public.beverage_type as enum ('beer', 'cider', 'wine', 'spirit', 'premix', 'other');
create type public.container_type as enum ('can', 'bottle', 'cask', 'keg', 'other');

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.product_categories (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  sort_order integer not null default 0,
  check (parent_id is distinct from id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete restrict,
  category_id uuid references public.product_categories (id) on delete set null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(name) between 1 and 200),
  flavour text,
  description text,
  is_alcoholic boolean not null default false,
  status public.catalog_status not null default 'active',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index products_identity_idx
  on public.products (brand_id, lower(name), lower(coalesce(flavour, '')));
create index products_category_id_idx on public.products (category_id);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  pack_description text not null,
  units_per_pack integer not null default 1 check (units_per_pack >= 1),
  unit_quantity numeric not null check (unit_quantity > 0),
  unit_measure public.serving_unit not null,
  -- Net contents of the whole pack, kept explicit for price-per-100 g/ml maths.
  net_quantity numeric generated always as (unit_quantity * units_per_pack) stored,
  serving_quantity numeric check (serving_quantity > 0),
  serving_unit public.serving_unit,
  servings_per_pack numeric check (servings_per_pack > 0),
  status public.catalog_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((serving_quantity is null) = (serving_unit is null))
);

create index product_variants_product_id_idx on public.product_variants (product_id);

create table public.product_barcodes (
  gtin text primary key check (gtin ~ '^(\d{8}|\d{12,14})$'),
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index product_barcodes_variant_id_idx on public.product_barcodes (variant_id);

-- Alcohol facts live beside, not inside, the shared product model.
create table public.alcohol_attributes (
  product_id uuid primary key references public.products (id) on delete cascade,
  beverage_type public.beverage_type not null,
  abv_percent numeric(4, 2) not null check (abv_percent >= 0 and abv_percent <= 100),
  abv_source_document_id uuid references public.source_documents (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.alcohol_container_attributes (
  variant_id uuid primary key references public.product_variants (id) on delete cascade,
  container_type public.container_type not null,
  container_volume_ml numeric not null check (container_volume_ml > 0),
  -- As printed on the label. Calculated values come from packages/core, not this column.
  labelled_standard_drinks numeric(4, 1) check (labelled_standard_drinks >= 0),
  created_at timestamptz not null default now()
);

-- Reference foods (e.g. the Australian Food Composition Database) for manual logging.
create table public.generic_foods (
  id uuid primary key default gen_random_uuid(),
  source_document_id uuid not null references public.source_documents (id),
  external_code text not null,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  unique (source_document_id, external_code)
);

create trigger products_set_updated_at before update on public.products
  for each row execute function private.set_updated_at();
create trigger product_variants_set_updated_at before update on public.product_variants
  for each row execute function private.set_updated_at();
create trigger alcohol_attributes_set_updated_at before update on public.alcohol_attributes
  for each row execute function private.set_updated_at();

alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_barcodes enable row level security;
alter table public.alcohol_attributes enable row level security;
alter table public.alcohol_container_attributes enable row level security;
alter table public.generic_foods enable row level security;

create policy "Product categories are publicly readable" on public.product_categories
  for select to anon, authenticated using (true);
create policy "Products are publicly readable" on public.products
  for select to anon, authenticated using (true);
create policy "Product variants are publicly readable" on public.product_variants
  for select to anon, authenticated using (true);
create policy "Barcodes are publicly readable" on public.product_barcodes
  for select to anon, authenticated using (true);
create policy "Alcohol attributes are publicly readable" on public.alcohol_attributes
  for select to anon, authenticated using (true);
create policy "Alcohol container attributes are publicly readable" on public.alcohol_container_attributes
  for select to anon, authenticated using (true);
create policy "Generic foods are publicly readable" on public.generic_foods
  for select to anon, authenticated using (true);

revoke all on public.product_categories, public.products, public.product_variants,
  public.product_barcodes, public.alcohol_attributes, public.alcohol_container_attributes,
  public.generic_foods from anon, authenticated;
grant select on public.product_categories, public.products, public.product_variants,
  public.product_barcodes, public.alcohol_attributes, public.alcohol_container_attributes,
  public.generic_foods to anon, authenticated;
