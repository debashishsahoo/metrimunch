-- Prices, with full history.
--
-- Each row is a period during which a price was seen unchanged at one
-- vendor, location and channel. Seeing the same price again only moves
-- last_seen_at forward; a different price starts a new row. Old rows are
-- never deleted, so the history is the table itself.

create type public.price_channel as enum ('in_store', 'online_pickup', 'online_delivery', 'website_listing');

create table public.price_observations (
  id uuid primary key default gen_random_uuid(),

  product_variant_id uuid references public.product_variants (id) on delete cascade,
  menu_item_variant_id uuid references public.menu_item_variants (id) on delete cascade,
  modifier_option_id uuid references public.modifier_options (id) on delete cascade,
  subject_id uuid generated always as (
    coalesce(product_variant_id, menu_item_variant_id, modifier_option_id)
  ) stored,

  vendor_id uuid not null references public.vendors (id) on delete cascade,
  vendor_location_id uuid references public.vendor_locations (id) on delete set null,
  channel public.price_channel not null,

  -- Whole cents avoid floating-point rounding. Modifier prices may be negative (a discount for removing).
  price_cents integer not null,
  is_promotion boolean not null default false,
  promotion_label text,

  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),

  source_document_id uuid not null references public.source_documents (id) on delete restrict,
  verification_status public.verification_status not null,
  ingestion_run_id uuid,
  created_at timestamptz not null default now(),

  constraint price_observations_one_subject check (
    num_nonnulls(product_variant_id, menu_item_variant_id, modifier_option_id) = 1
  ),
  constraint price_observations_sign check (modifier_option_id is not null or price_cents >= 0),
  constraint price_observations_period check (last_seen_at >= first_seen_at),
  constraint price_observations_promotion_label check (is_promotion or promotion_label is null)
);

create index price_observations_lookup_idx
  on public.price_observations (subject_id, vendor_id, vendor_location_id, channel, last_seen_at desc);

create view public.current_prices
with (security_invoker = true) as
select distinct on (subject_id, vendor_id, vendor_location_id, channel) *
from public.price_observations
order by subject_id, vendor_id, vendor_location_id, channel, last_seen_at desc;

comment on view public.current_prices is
  'Latest observed price per subject, vendor, location and channel. Check last_seen_at for staleness.';

-- Records one sighting of a price. Used by ingestion (service role only).
create function public.record_price_observation(
  p_subject_column text,
  p_subject_id uuid,
  p_vendor_id uuid,
  p_vendor_location_id uuid,
  p_channel public.price_channel,
  p_price_cents integer,
  p_is_promotion boolean,
  p_promotion_label text,
  p_source_document_id uuid,
  p_verification_status public.verification_status,
  p_seen_at timestamptz default now(),
  p_ingestion_run_id uuid default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  latest public.price_observations;
  result_id uuid;
begin
  if p_subject_column not in ('product_variant_id', 'menu_item_variant_id', 'modifier_option_id') then
    raise exception 'Unknown price subject column: %', p_subject_column;
  end if;

  select * into latest
  from public.price_observations
  where subject_id = p_subject_id
    and vendor_id = p_vendor_id
    and vendor_location_id is not distinct from p_vendor_location_id
    and channel = p_channel
  order by last_seen_at desc
  limit 1
  for update;

  if found
     and latest.price_cents = p_price_cents
     and latest.is_promotion = p_is_promotion
     and p_seen_at >= latest.last_seen_at then
    update public.price_observations
    set last_seen_at = p_seen_at
    where id = latest.id;
    return latest.id;
  end if;

  insert into public.price_observations (
    product_variant_id, menu_item_variant_id, modifier_option_id,
    vendor_id, vendor_location_id, channel, price_cents, is_promotion, promotion_label,
    first_seen_at, last_seen_at, source_document_id, verification_status, ingestion_run_id
  ) values (
    case when p_subject_column = 'product_variant_id' then p_subject_id end,
    case when p_subject_column = 'menu_item_variant_id' then p_subject_id end,
    case when p_subject_column = 'modifier_option_id' then p_subject_id end,
    p_vendor_id, p_vendor_location_id, p_channel, p_price_cents, p_is_promotion, p_promotion_label,
    p_seen_at, p_seen_at, p_source_document_id, p_verification_status, p_ingestion_run_id
  )
  returning id into result_id;

  return result_id;
end;
$$;

revoke execute on function public.record_price_observation from public, anon, authenticated;
grant execute on function public.record_price_observation to service_role;

alter table public.price_observations enable row level security;

create policy "Prices are publicly readable" on public.price_observations
  for select to anon, authenticated using (true);

revoke all on public.price_observations, public.current_prices from anon, authenticated;
grant select on public.price_observations, public.current_prices to anon, authenticated;
