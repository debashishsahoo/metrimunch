-- Restaurant menus and customisation.
--
-- menu_items -> menu_item_variants (sizes) -> modifier_groups -> modifier_options
--
-- A variant's standard build is its list of variant_components. Official
-- nutrition is published for particular builds ("Bowl, mild, grilled
-- chicken"); those are stored as menu_configurations and act as anchors that
-- the customisation calculator starts from.

create type public.component_class as enum (
  'base', 'protein', 'vegetable', 'legume', 'sauce', 'cheese', 'topping', 'bread', 'side', 'other'
);

create type public.modifier_action as enum ('select', 'add', 'remove', 'swap');
create type public.option_rule_type as enum ('excludes', 'requires');

create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  sort_order integer not null default 0,
  unique (vendor_id, slug)
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  menu_category_id uuid references public.menu_categories (id) on delete set null,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  description text,
  status public.catalog_status not null default 'active',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vendor_id, slug)
);

create index menu_items_menu_category_id_idx on public.menu_items (menu_category_id);

create table public.menu_item_variants (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  size_label text not null,
  is_default boolean not null default false,
  -- Incremented whenever anything that affects this variant's nutrition or
  -- price changes. Cached optimisation results are keyed on it.
  data_version bigint not null default 1,
  status public.catalog_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (menu_item_id, slug)
);

create unique index menu_item_variants_one_default_idx
  on public.menu_item_variants (menu_item_id) where is_default;

create table public.components (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  component_class public.component_class not null,
  unique (vendor_id, slug)
);

create table public.variant_components (
  variant_id uuid not null references public.menu_item_variants (id) on delete cascade,
  component_id uuid not null references public.components (id) on delete restrict,
  portion_quantity numeric check (portion_quantity > 0),
  portion_unit public.serving_unit,
  is_removable boolean not null default true,
  primary key (variant_id, component_id),
  check ((portion_quantity is null) = (portion_unit is null))
);

create table public.modifier_groups (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.menu_item_variants (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  min_select integer not null default 0 check (min_select >= 0),
  -- null means no upper limit on the number of options chosen
  max_select integer check (max_select >= 1),
  sort_order integer not null default 0,
  unique (variant_id, slug),
  check (max_select is null or max_select >= min_select)
);

create table public.modifier_options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.modifier_groups (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  label text not null,
  action public.modifier_action not null,
  component_id uuid references public.components (id) on delete restrict,
  replaces_component_id uuid references public.components (id) on delete restrict,
  max_quantity integer not null default 1 check (max_quantity between 1 and 10),
  is_default boolean not null default false,
  sort_order integer not null default 0,
  unique (group_id, slug),
  check (action <> 'swap' or replaces_component_id is not null),
  check (action not in ('add', 'remove') or component_id is not null)
);

create index modifier_options_group_id_idx on public.modifier_options (group_id);

create table public.modifier_option_rules (
  option_id uuid not null references public.modifier_options (id) on delete cascade,
  other_option_id uuid not null references public.modifier_options (id) on delete cascade,
  rule_type public.option_rule_type not null,
  primary key (option_id, other_option_id, rule_type),
  check (option_id <> other_option_id)
);

create table public.menu_configurations (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.menu_item_variants (id) on delete cascade,
  label text not null,
  is_standard boolean not null default false,
  created_at timestamptz not null default now(),
  unique (variant_id, label)
);

create unique index menu_configurations_one_standard_idx
  on public.menu_configurations (variant_id) where is_standard;

create table public.menu_configuration_options (
  configuration_id uuid not null references public.menu_configurations (id) on delete cascade,
  option_id uuid not null references public.modifier_options (id) on delete cascade,
  quantity integer not null default 1 check (quantity >= 1),
  primary key (configuration_id, option_id)
);

create trigger menu_items_set_updated_at before update on public.menu_items
  for each row execute function private.set_updated_at();
create trigger menu_item_variants_set_updated_at before update on public.menu_item_variants
  for each row execute function private.set_updated_at();

alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_item_variants enable row level security;
alter table public.components enable row level security;
alter table public.variant_components enable row level security;
alter table public.modifier_groups enable row level security;
alter table public.modifier_options enable row level security;
alter table public.modifier_option_rules enable row level security;
-- Cross-table consistency. Foreign keys can't express "these two rows belong
-- to the same menu item", so these triggers do. Without them a bad import
-- could attach one item's options to another item's official build.

create function private.option_variant(target_option_id uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  select g.variant_id
  from public.modifier_options o
  join public.modifier_groups g on g.id = o.group_id
  where o.id = target_option_id;
$$;

create function private.variant_vendor(target_variant_id uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  select i.vendor_id
  from public.menu_item_variants v
  join public.menu_items i on i.id = v.menu_item_id
  where v.id = target_variant_id;
$$;

create function private.check_configuration_option()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.option_variant(new.option_id) is distinct from
     (select variant_id from public.menu_configurations where id = new.configuration_id) then
    raise exception 'Option % does not belong to the same menu item variant as configuration %',
      new.option_id, new.configuration_id using errcode = '23514';
  end if;
  return new;
end;
$$;

create function private.check_option_rule()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.option_variant(new.option_id) is distinct from private.option_variant(new.other_option_id) then
    raise exception 'Option rules must link options of the same menu item variant' using errcode = '23514';
  end if;
  return new;
end;
$$;

create function private.component_vendor(target_component_id uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  select vendor_id from public.components where id = target_component_id;
$$;

create function private.check_variant_component_vendor()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.component_vendor(new.component_id) is distinct from private.variant_vendor(new.variant_id) then
    raise exception 'Component belongs to a different vendor than the menu item' using errcode = '23514';
  end if;
  return new;
end;
$$;

create function private.check_option_component_vendor()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  vendor uuid := private.variant_vendor((select variant_id from public.modifier_groups where id = new.group_id));
begin
  if (new.component_id is not null and private.component_vendor(new.component_id) is distinct from vendor)
     or (new.replaces_component_id is not null
         and private.component_vendor(new.replaces_component_id) is distinct from vendor) then
    raise exception 'Option uses a component from a different vendor than the menu item' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger menu_configuration_options_same_variant
  before insert or update on public.menu_configuration_options
  for each row execute function private.check_configuration_option();
create trigger modifier_option_rules_same_variant
  before insert or update on public.modifier_option_rules
  for each row execute function private.check_option_rule();
create trigger variant_components_same_vendor
  before insert or update on public.variant_components
  for each row execute function private.check_variant_component_vendor();
create trigger modifier_options_same_vendor
  before insert or update on public.modifier_options
  for each row execute function private.check_option_component_vendor();

alter table public.menu_configurations enable row level security;
alter table public.menu_configuration_options enable row level security;

create policy "Menu categories are publicly readable" on public.menu_categories
  for select to anon, authenticated using (true);
create policy "Menu items are publicly readable" on public.menu_items
  for select to anon, authenticated using (true);
create policy "Menu item variants are publicly readable" on public.menu_item_variants
  for select to anon, authenticated using (true);
create policy "Components are publicly readable" on public.components
  for select to anon, authenticated using (true);
create policy "Variant components are publicly readable" on public.variant_components
  for select to anon, authenticated using (true);
create policy "Modifier groups are publicly readable" on public.modifier_groups
  for select to anon, authenticated using (true);
create policy "Modifier options are publicly readable" on public.modifier_options
  for select to anon, authenticated using (true);
create policy "Modifier option rules are publicly readable" on public.modifier_option_rules
  for select to anon, authenticated using (true);
create policy "Menu configurations are publicly readable" on public.menu_configurations
  for select to anon, authenticated using (true);
create policy "Menu configuration options are publicly readable" on public.menu_configuration_options
  for select to anon, authenticated using (true);

revoke all on public.menu_categories, public.menu_items, public.menu_item_variants,
  public.components, public.variant_components, public.modifier_groups, public.modifier_options,
  public.modifier_option_rules, public.menu_configurations, public.menu_configuration_options
  from anon, authenticated;
grant select on public.menu_categories, public.menu_items, public.menu_item_variants,
  public.components, public.variant_components, public.modifier_groups, public.modifier_options,
  public.modifier_option_rules, public.menu_configurations, public.menu_configuration_options
  to anon, authenticated;
