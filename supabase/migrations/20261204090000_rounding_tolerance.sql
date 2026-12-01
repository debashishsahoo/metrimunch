-- Printed nutrition labels round each value on its own, so a part can read
-- 0.1 g above its total (Grill'd prints 4.5 g sugars in 4.4 g carbohydrate).
-- Allow that rounding, as the ingestion validator already does; anything
-- larger is still refused.
alter table public.nutrition_profiles drop constraint nutrition_profiles_parts_within_totals;
alter table public.nutrition_profiles add constraint nutrition_profiles_parts_within_totals check (
  basis = 'delta'
  or (
    (sugars_g is null or carbohydrate_g is null or sugars_g <= carbohydrate_g + 0.1)
    and (fat_saturated_g is null or fat_total_g is null or fat_saturated_g <= fat_total_g + 0.1)
  )
);
