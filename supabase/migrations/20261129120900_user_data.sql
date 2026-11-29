-- Per-user data: profile, preferences, targets, custom foods, saved meals,
-- diary and favourites. Every table is private to its owner via RLS.
--
-- Diary entries keep a snapshot of nutrition and price at the time they were
-- logged, so a past day never changes when catalog data is updated. Saved
-- meals are templates instead: they are recalculated from current data.

create type public.meal_slot as enum ('breakfast', 'lunch', 'dinner', 'snack', 'drink');
create type public.energy_unit as enum ('kj', 'kcal');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (length(display_name) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  energy_unit public.energy_unit not null default 'kcal',
  dietary_flags text[] not null default '{}',
  default_vendor_location_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.daily_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  effective_from date not null,
  energy_kj numeric check (energy_kj > 0),
  protein_g numeric check (protein_g >= 0),
  carbohydrate_g numeric check (carbohydrate_g >= 0),
  fat_total_g numeric check (fat_total_g >= 0),
  fibre_g numeric check (fibre_g >= 0),
  sodium_mg numeric check (sodium_mg >= 0),
  budget_cents integer check (budget_cents >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, effective_from)
);

create table public.custom_foods (
  -- Client-generated ids let guest data migrate idempotently on sign-up.
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  brand_text text check (length(brand_text) <= 120),
  serving_quantity numeric not null check (serving_quantity > 0),
  serving_unit public.serving_unit not null,
  serving_description text check (length(serving_description) <= 120),
  energy_kj numeric check (energy_kj >= 0),
  protein_g numeric check (protein_g >= 0),
  carbohydrate_g numeric check (carbohydrate_g >= 0),
  sugars_g numeric check (sugars_g >= 0),
  fat_total_g numeric check (fat_total_g >= 0),
  fat_saturated_g numeric check (fat_saturated_g >= 0),
  fibre_g numeric check (fibre_g >= 0),
  sodium_mg numeric check (sodium_mg >= 0),
  notes text check (length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.saved_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  notes text check (length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.saved_meal_items (
  id uuid primary key default gen_random_uuid(),
  saved_meal_id uuid not null,
  user_id uuid not null,
  product_variant_id uuid references public.product_variants (id) on delete cascade,
  menu_item_variant_id uuid references public.menu_item_variants (id) on delete cascade,
  custom_food_id uuid,
  generic_food_id uuid references public.generic_foods (id) on delete cascade,
  -- Restaurant customisation: [{ "option_id": uuid, "quantity": int }]
  selections jsonb not null default '[]'::jsonb check (jsonb_typeof(selections) = 'array'),
  quantity numeric not null default 1 check (quantity > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  -- The composite key guarantees an item can only belong to a meal owned by the same user.
  foreign key (saved_meal_id, user_id) references public.saved_meals (id, user_id) on delete cascade,
  -- Custom foods are private, so they can only be referenced by their owner.
  foreign key (custom_food_id, user_id) references public.custom_foods (id, user_id) on delete cascade,
  check (num_nonnulls(product_variant_id, menu_item_variant_id, custom_food_id, generic_food_id) = 1)
);

create index saved_meal_items_saved_meal_id_idx on public.saved_meal_items (saved_meal_id);

create table public.diary_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null,
  meal_slot public.meal_slot not null,
  -- Links back to the catalog where possible. If the catalog item is later
  -- removed the link is cleared but the snapshot below keeps the entry intact.
  product_variant_id uuid references public.product_variants (id) on delete set null,
  menu_item_variant_id uuid references public.menu_item_variants (id) on delete set null,
  custom_food_id uuid,
  generic_food_id uuid references public.generic_foods (id) on delete set null,
  selections jsonb not null default '[]'::jsonb check (jsonb_typeof(selections) = 'array'),
  item_name text not null check (length(item_name) between 1 and 200),
  quantity numeric not null check (quantity > 0),
  quantity_description text check (length(quantity_description) <= 80),

  energy_kj numeric check (energy_kj >= 0),
  protein_g numeric check (protein_g >= 0),
  carbohydrate_g numeric check (carbohydrate_g >= 0),
  sugars_g numeric check (sugars_g >= 0),
  fat_total_g numeric check (fat_total_g >= 0),
  fat_saturated_g numeric check (fat_saturated_g >= 0),
  fibre_g numeric check (fibre_g >= 0),
  sodium_mg numeric check (sodium_mg >= 0),
  standard_drinks numeric check (standard_drinks >= 0),
  price_cents integer check (price_cents >= 0),
  -- The weakest verification status among the values that went into the snapshot.
  snapshot_verification public.verification_status not null,
  -- False when one or more nutrients were not published for this item.
  snapshot_is_complete boolean not null,

  logged_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (custom_food_id, user_id) references public.custom_foods (id, user_id)
    on delete set null (custom_food_id),
  check (num_nonnulls(product_variant_id, menu_item_variant_id, custom_food_id, generic_food_id) <= 1)
);

create index diary_entries_user_date_idx on public.diary_entries (user_id, entry_date);

create table public.favourites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_variant_id uuid references public.product_variants (id) on delete cascade,
  menu_item_variant_id uuid references public.menu_item_variants (id) on delete cascade,
  custom_food_id uuid,
  generic_food_id uuid references public.generic_foods (id) on delete cascade,
  selections jsonb not null default '[]'::jsonb check (jsonb_typeof(selections) = 'array'),
  label text check (length(label) <= 120),
  created_at timestamptz not null default now(),
  foreign key (custom_food_id, user_id) references public.custom_foods (id, user_id) on delete cascade,
  check (num_nonnulls(product_variant_id, menu_item_variant_id, custom_food_id, generic_food_id) = 1)
);

create index favourites_user_id_idx on public.favourites (user_id);

-- Create a profile row for each new account. Runs as the table owner because
-- the auth service inserts users, not the user themselves.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger user_preferences_set_updated_at before update on public.user_preferences
  for each row execute function private.set_updated_at();
create trigger custom_foods_set_updated_at before update on public.custom_foods
  for each row execute function private.set_updated_at();
create trigger saved_meals_set_updated_at before update on public.saved_meals
  for each row execute function private.set_updated_at();
create trigger diary_entries_set_updated_at before update on public.diary_entries
  for each row execute function private.set_updated_at();

-- Row-level security: owners only. Policies are split per operation so each
-- one can be read and tested on its own.

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.daily_targets enable row level security;
alter table public.custom_foods enable row level security;
alter table public.saved_meals enable row level security;
alter table public.saved_meal_items enable row level security;
alter table public.diary_entries enable row level security;
alter table public.favourites enable row level security;

create policy "Users read their own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Users update their own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Users read their own preferences" on public.user_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users update their own preferences" on public.user_preferences
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

do $$
declare
  owned_table text;
begin
  foreach owned_table in array array[
    'daily_targets', 'custom_foods', 'saved_meals', 'saved_meal_items', 'diary_entries', 'favourites'
  ]
  loop
    execute format(
      'create policy "Users read their own rows" on public.%I for select to authenticated
         using ((select auth.uid()) = user_id)', owned_table);
    execute format(
      'create policy "Users add their own rows" on public.%I for insert to authenticated
         with check ((select auth.uid()) = user_id)', owned_table);
    execute format(
      'create policy "Users change their own rows" on public.%I for update to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', owned_table);
    execute format(
      'create policy "Users delete their own rows" on public.%I for delete to authenticated
         using ((select auth.uid()) = user_id)', owned_table);
  end loop;
end;
$$;

revoke all on public.profiles, public.user_preferences, public.daily_targets, public.custom_foods,
  public.saved_meals, public.saved_meal_items, public.diary_entries, public.favourites
  from anon, authenticated;

grant select, update (display_name) on public.profiles to authenticated;
grant select, update (energy_unit, dietary_flags, default_vendor_location_ids) on public.user_preferences to authenticated;
grant select, insert, update, delete on public.daily_targets, public.custom_foods, public.saved_meals,
  public.saved_meal_items, public.diary_entries, public.favourites to authenticated;
