-- Precomputed optimisation results and their invalidation.
--
-- Results are only valid for the data_version of the variant they were
-- computed against. Any change to nutrition, prices or menu structure for a
-- variant bumps its data_version and deletes cached results for it in the
-- same transaction, so a stale recommendation can never be served.

create type public.optimisation_objective as enum (
  'max_protein_per_dollar',
  'max_protein_per_kcal',
  'max_protein_within_kcal',
  'min_kcal_with_protein',
  'min_cost_with_protein',
  'target_range',
  'balanced'
);

create table public.optimisation_results (
  id uuid primary key default gen_random_uuid(),
  menu_item_variant_id uuid not null references public.menu_item_variants (id) on delete cascade,
  vendor_location_id uuid references public.vendor_locations (id) on delete cascade,
  data_version bigint not null,
  engine_version text not null,
  objective public.optimisation_objective not null,
  constraints jsonb not null,
  constraints_hash text not null check (constraints_hash ~ '^[0-9a-f]{64}$'),
  result jsonb not null,
  computed_at timestamptz not null default now(),
  unique nulls not distinct (menu_item_variant_id, vendor_location_id, objective, constraints_hash, engine_version)
);

create function private.invalidate_variant(target_variant_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if target_variant_id is null then
    return;
  end if;
  update public.menu_item_variants
  set data_version = data_version + 1
  where id = target_variant_id;
  delete from public.optimisation_results
  where menu_item_variant_id = target_variant_id;
end;
$$;

create function private.variant_for_option(target_option_id uuid)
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

create function private.variant_for_configuration(target_configuration_id uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  select variant_id from public.menu_configurations where id = target_configuration_id;
$$;

-- One trigger function per table keeps each lookup obvious.

create function private.invalidate_from_nutrition()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  row_data public.nutrition_profiles := coalesce(new, old);
begin
  if row_data.modifier_option_id is not null then
    perform private.invalidate_variant(private.variant_for_option(row_data.modifier_option_id));
  elsif row_data.menu_configuration_id is not null then
    perform private.invalidate_variant(private.variant_for_configuration(row_data.menu_configuration_id));
  end if;
  return null;
end;
$$;

create function private.invalidate_from_price()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  row_data public.price_observations := coalesce(new, old);
begin
  -- Seeing an unchanged price again does not change any result.
  if tg_op = 'UPDATE' and new.price_cents = old.price_cents and new.is_promotion = old.is_promotion then
    return null;
  end if;
  if row_data.modifier_option_id is not null then
    perform private.invalidate_variant(private.variant_for_option(row_data.modifier_option_id));
  elsif row_data.menu_item_variant_id is not null then
    perform private.invalidate_variant(row_data.menu_item_variant_id);
  end if;
  return null;
end;
$$;

create function private.invalidate_from_option()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.invalidate_variant(
    (select variant_id from public.modifier_groups where id = coalesce(new.group_id, old.group_id))
  );
  return null;
end;
$$;

create function private.invalidate_from_variant_child()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- variant_components, modifier_groups and menu_configurations all carry variant_id directly.
  perform private.invalidate_variant(coalesce(new.variant_id, old.variant_id));
  return null;
end;
$$;

create trigger nutrition_profiles_invalidate after insert or update or delete on public.nutrition_profiles
  for each row execute function private.invalidate_from_nutrition();
create trigger price_observations_invalidate after insert or update or delete on public.price_observations
  for each row execute function private.invalidate_from_price();
create trigger modifier_options_invalidate after insert or update or delete on public.modifier_options
  for each row execute function private.invalidate_from_option();
create trigger variant_components_invalidate after insert or update or delete on public.variant_components
  for each row execute function private.invalidate_from_variant_child();
create trigger modifier_groups_invalidate after insert or update or delete on public.modifier_groups
  for each row execute function private.invalidate_from_variant_child();
create trigger menu_configurations_invalidate after insert or update or delete on public.menu_configurations
  for each row execute function private.invalidate_from_variant_child();

revoke execute on function private.invalidate_variant(uuid) from public, anon, authenticated;
grant execute on function private.invalidate_variant(uuid) to service_role;

alter table public.optimisation_results enable row level security;

create policy "Optimisation results are publicly readable" on public.optimisation_results
  for select to anon, authenticated using (true);

revoke all on public.optimisation_results from anon, authenticated;
grant select on public.optimisation_results to anon, authenticated;
