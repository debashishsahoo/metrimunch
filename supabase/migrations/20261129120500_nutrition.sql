-- One nutrition shape for every kind of food and drink.
--
-- A profile belongs to exactly one subject (an "exclusive arc"): a packaged
-- product, an official menu configuration, a modifier option, or a generic
-- food. Each subject column is a real foreign key, and a CHECK ensures only
-- one is set.
--
-- NULL means "not reported by the source". It is never treated as zero.

create type public.nutrition_basis as enum ('per_serving', 'per_100g', 'per_100ml', 'delta');

create table public.nutrients (
  code text primary key check (code ~ '^[a-z][a-z0-9_]*$'),
  name text not null,
  unit text not null check (unit in ('g', 'mg', 'ug')),
  sort_order integer not null default 0
);

create table public.nutrition_profiles (
  id uuid primary key default gen_random_uuid(),

  product_id uuid references public.products (id) on delete cascade,
  menu_configuration_id uuid references public.menu_configurations (id) on delete cascade,
  modifier_option_id uuid references public.modifier_options (id) on delete cascade,
  generic_food_id uuid references public.generic_foods (id) on delete cascade,
  subject_id uuid generated always as (
    coalesce(product_id, menu_configuration_id, modifier_option_id, generic_food_id)
  ) stored,

  basis public.nutrition_basis not null,
  serving_quantity numeric check (serving_quantity > 0),
  serving_unit public.serving_unit,
  serving_description text,
  item_weight_g numeric check (item_weight_g > 0),

  energy_kj numeric,
  energy_kcal numeric,
  energy_kcal_is_derived boolean not null default false,
  protein_g numeric,
  carbohydrate_g numeric,
  sugars_g numeric,
  fat_total_g numeric,
  fat_saturated_g numeric,
  fibre_g numeric,
  sodium_mg numeric,

  source_document_id uuid not null references public.source_documents (id) on delete restrict,
  -- Where in the document the values were read, e.g. "p17 · BOWL · Mild Grilled Chicken".
  source_locator text,
  -- The values exactly as printed, before normalisation.
  source_values jsonb not null default '{}'::jsonb,
  verification_status public.verification_status not null,
  -- How a derived or estimated value was produced. Required for those statuses.
  derivation jsonb,

  collected_at timestamptz not null default now(),
  last_verified_at timestamptz,
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  ingestion_run_id uuid,
  created_at timestamptz not null default now(),

  constraint nutrition_profiles_one_subject check (
    num_nonnulls(product_id, menu_configuration_id, modifier_option_id, generic_food_id) = 1
  ),
  -- Modifier options always describe a change to a meal; everything else is absolute.
  constraint nutrition_profiles_delta_only_for_modifiers check (
    (modifier_option_id is not null) = (basis = 'delta')
  ),
  constraint nutrition_profiles_serving_pair check ((serving_quantity is null) = (serving_unit is null)),
  constraint nutrition_profiles_validity check (valid_to is null or valid_to > valid_from),
  constraint nutrition_profiles_derivation_explained check (
    verification_status not in ('official_derived', 'estimated') or derivation is not null
  ),
  constraint nutrition_profiles_non_negative check (
    basis = 'delta' or (
      coalesce(energy_kj, 0) >= 0 and coalesce(energy_kcal, 0) >= 0 and coalesce(protein_g, 0) >= 0
      and coalesce(carbohydrate_g, 0) >= 0 and coalesce(sugars_g, 0) >= 0
      and coalesce(fat_total_g, 0) >= 0 and coalesce(fat_saturated_g, 0) >= 0
      and coalesce(fibre_g, 0) >= 0 and coalesce(sodium_mg, 0) >= 0
    )
  ),
  constraint nutrition_profiles_parts_within_totals check (
    basis = 'delta' or (
      (sugars_g is null or carbohydrate_g is null or sugars_g <= carbohydrate_g)
      and (fat_saturated_g is null or fat_total_g is null or fat_saturated_g <= fat_total_g)
    )
  ),
  constraint nutrition_profiles_per_100_bounds check (
    basis not in ('per_100g', 'per_100ml') or (
      coalesce(protein_g, 0) + coalesce(carbohydrate_g, 0) + coalesce(fat_total_g, 0)
        + coalesce(fibre_g, 0) <= 100
      and coalesce(energy_kj, 0) <= 3800
    )
  )
);

comment on table public.nutrition_profiles is
  'Nutrition values with provenance. History is kept by closing rows (valid_to) rather than updating them.';

create index nutrition_profiles_subject_idx on public.nutrition_profiles (subject_id, basis) where valid_to is null;
create index nutrition_profiles_source_document_id_idx on public.nutrition_profiles (source_document_id);

-- A subject can have several current profiles from different sources, but only one per document and basis.
create unique index nutrition_profiles_one_current_per_document_idx
  on public.nutrition_profiles (subject_id, basis, source_document_id) where valid_to is null;

create table public.nutrition_profile_micronutrients (
  profile_id uuid not null references public.nutrition_profiles (id) on delete cascade,
  nutrient_code text not null references public.nutrients (code),
  amount numeric not null,
  primary key (profile_id, nutrient_code)
);

-- Preference order when a subject has more than one current source.
create function private.verification_rank(status public.verification_status)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case status
    when 'official' then 1
    when 'official_derived' then 2
    when 'manually_verified' then 3
    when 'third_party' then 4
    when 'manually_collected' then 5
    when 'estimated' then 6
    when 'unverified' then 7
  end;
$$;

grant execute on function private.verification_rank(public.verification_status) to anon, authenticated, service_role;

create view public.preferred_nutrition_profiles
with (security_invoker = true) as
select distinct on (subject_id, basis) *
from public.nutrition_profiles
where valid_to is null
order by subject_id, basis, private.verification_rank(verification_status), collected_at desc;

comment on view public.preferred_nutrition_profiles is
  'The single best current profile per subject and basis: most trustworthy source first, then most recent.';

alter table public.nutrients enable row level security;
alter table public.nutrition_profiles enable row level security;
alter table public.nutrition_profile_micronutrients enable row level security;

create policy "Nutrients are publicly readable" on public.nutrients
  for select to anon, authenticated using (true);
create policy "Nutrition profiles are publicly readable" on public.nutrition_profiles
  for select to anon, authenticated using (true);
create policy "Micronutrient values are publicly readable" on public.nutrition_profile_micronutrients
  for select to anon, authenticated using (true);

revoke all on public.nutrients, public.nutrition_profiles, public.nutrition_profile_micronutrients,
  public.preferred_nutrition_profiles from anon, authenticated;
grant select on public.nutrients, public.nutrition_profiles, public.nutrition_profile_micronutrients,
  public.preferred_nutrition_profiles to anon, authenticated;

insert into public.nutrients (code, name, unit, sort_order) values
  ('calcium', 'Calcium', 'mg', 10),
  ('iron', 'Iron', 'mg', 20),
  ('potassium', 'Potassium', 'mg', 30),
  ('magnesium', 'Magnesium', 'mg', 40),
  ('zinc', 'Zinc', 'mg', 50),
  ('vitamin_c', 'Vitamin C', 'mg', 60),
  ('vitamin_d', 'Vitamin D', 'ug', 70),
  ('vitamin_b12', 'Vitamin B12', 'ug', 80),
  ('folate', 'Folate', 'ug', 90),
  ('trans_fat', 'Trans fat', 'g', 100),
  ('caffeine', 'Caffeine', 'mg', 110);
