-- Faster catalog_entries: look up prices and nutrition by subject_id.
--
-- current_prices and preferred_nutrition_profiles pick one row per subject
-- with DISTINCT ON (subject_id, ...). Filtering them by subject_id lets
-- Postgres apply the filter before that step and read one subject's rows
-- through the index. Filtering by menu_item_variant_id, product_id and the
-- like (the same values, in other columns) couldn't be pushed down, so every
-- item sorted every price and nutrition row first: about 1 s for one
-- restaurant's menu, growing with the price history. Same rows, same columns.

create or replace view public.catalog_entries
with (security_invoker = true) as
with menu_entries as (
  select
    'restaurant'::public.catalog_kind as kind,
    mv.id as entry_id,
    i.slug as slug,
    vendor.slug as vendor_slug,
    i.name,
    case when (select count(*) from public.menu_item_variants other where other.menu_item_id = i.id) > 1
         then mv.size_label end as detail,
    vendor.name as maker_name,
    category.name as category_name,
    category.slug as category_slug,
    (i.is_sample or vendor.is_sample) as is_sample,
    np.serving_quantity,
    np.serving_unit,
    np.serving_description,
    np.energy_kj, np.energy_kcal, np.protein_g, np.carbohydrate_g, np.sugars_g,
    np.fat_total_g, np.fat_saturated_g, np.fibre_g, np.sodium_mg,
    np.verification_status as nutrition_status,
    false as nutrition_is_scaled,
    coalesce(np.last_verified_at, np.collected_at) as nutrition_checked_at,
    price.price_cents,
    price.price_cents::numeric as price_per_serving_cents,
    price.vendor_location_id as price_location_id,
    price.channel as price_channel,
    price.verification_status as price_status,
    price.last_seen_at as price_seen_at,
    null::numeric as unit_price_cents,
    null::public.serving_unit as unit_price_measure,
    null::numeric as abv_percent,
    null::numeric as standard_drinks,
    null::boolean as standard_drinks_is_labelled
  from public.menu_item_variants mv
  join public.menu_items i on i.id = mv.menu_item_id
  join public.vendors vendor on vendor.id = i.vendor_id
  left join public.menu_categories category on category.id = i.menu_category_id
  left join public.menu_configurations standard on standard.variant_id = mv.id and standard.is_standard
  left join lateral (
    select *
    from public.preferred_nutrition_profiles candidate
    where candidate.subject_id = standard.id and candidate.basis = 'per_serving'
  ) np on true
  left join lateral (
    select cp.price_cents, cp.vendor_location_id, cp.channel, cp.verification_status, cp.last_seen_at
    from public.current_prices cp
    where cp.subject_id = mv.id
    order by cp.price_cents, cp.last_seen_at desc
    limit 1
  ) price on true
  where mv.is_default and mv.status = 'active' and i.status = 'active'
),

product_entries as (
  select
    case when p.is_alcoholic then 'alcohol' else 'grocery' end::public.catalog_kind as kind,
    pv.id as entry_id,
    pv.slug as slug,
    null::text as vendor_slug,
    case when p.flavour is null then p.name else p.name || ' ' || p.flavour end as name,
    pv.pack_description as detail,
    brand.name as maker_name,
    category.name as category_name,
    category.slug as category_slug,
    (p.is_sample or brand.is_sample) as is_sample,
    coalesce(pv.serving_quantity, np.serving_quantity) as serving_quantity,
    coalesce(pv.serving_unit, np.serving_unit) as serving_unit,
    np.serving_description,
    np.energy_kj * scale.factor as energy_kj,
    np.energy_kcal * scale.factor as energy_kcal,
    np.protein_g * scale.factor as protein_g,
    np.carbohydrate_g * scale.factor as carbohydrate_g,
    np.sugars_g * scale.factor as sugars_g,
    np.fat_total_g * scale.factor as fat_total_g,
    np.fat_saturated_g * scale.factor as fat_saturated_g,
    np.fibre_g * scale.factor as fibre_g,
    np.sodium_mg * scale.factor as sodium_mg,
    case when scale.factor is null then null else np.verification_status end as nutrition_status,
    coalesce(np.basis <> 'per_serving', false) as nutrition_is_scaled,
    coalesce(np.last_verified_at, np.collected_at) as nutrition_checked_at,
    price.price_cents,
    price.price_cents::numeric / coalesce(pv.servings_per_pack, pv.units_per_pack) as price_per_serving_cents,
    price.vendor_location_id as price_location_id,
    price.channel as price_channel,
    price.verification_status as price_status,
    price.last_seen_at as price_seen_at,
    case when pv.unit_measure in ('g', 'ml') then price.price_cents::numeric / pv.net_quantity * 100 end
      as unit_price_cents,
    case when pv.unit_measure in ('g', 'ml') then pv.unit_measure end as unit_price_measure,
    alcohol.abv_percent,
    coalesce(
      container.labelled_standard_drinks,
      round(container.container_volume_ml * alcohol.abv_percent / 100 * 0.789 / 10, 1)
    ) as standard_drinks,
    case when container.variant_id is null then null
         else container.labelled_standard_drinks is not null end as standard_drinks_is_labelled
  from public.product_variants pv
  join public.products p on p.id = pv.product_id
  join public.brands brand on brand.id = p.brand_id
  left join public.product_categories category on category.id = p.category_id
  left join public.alcohol_attributes alcohol on alcohol.product_id = p.id
  left join public.alcohol_container_attributes container on container.variant_id = pv.id
  -- Prefer a per-serving profile; fall back to per-100 values that can be scaled.
  left join lateral (
    select *
    from public.preferred_nutrition_profiles candidate
    where candidate.subject_id = p.id
    order by candidate.basis = 'per_serving' desc
    limit 1
  ) np on true
  cross join lateral (
    select case
      when np.basis = 'per_serving' then 1::numeric
      when np.basis = 'per_100g' and pv.serving_unit = 'g' then pv.serving_quantity / 100
      when np.basis = 'per_100ml' and pv.serving_unit = 'ml' then pv.serving_quantity / 100
    end as factor
  ) scale
  left join lateral (
    select cp.price_cents, cp.vendor_location_id, cp.channel, cp.verification_status, cp.last_seen_at
    from public.current_prices cp
    where cp.subject_id = pv.id
    order by cp.price_cents, cp.last_seen_at desc
    limit 1
  ) price on true
  where pv.status = 'active' and p.status = 'active'
),

entries as (
  select * from menu_entries
  union all
  select * from product_entries
)

select
  e.*,
  location.name as price_location_name,
  case when e.price_per_serving_cents > 0 and e.protein_g is not null
       then e.protein_g / (e.price_per_serving_cents / 100) end as protein_per_dollar,
  case when e.price_per_serving_cents > 0 and e.energy_kcal is not null
       then e.energy_kcal / (e.price_per_serving_cents / 100) end as kcal_per_dollar,
  case when e.protein_g > 0 and e.price_per_serving_cents is not null
       then e.price_per_serving_cents / e.protein_g * 10 end as cost_per_10g_protein_cents,
  lower(concat_ws(' ', e.name, e.detail, e.maker_name, e.category_name)) as search_text
from entries e
left join public.vendor_locations location on location.id = e.price_location_id;
