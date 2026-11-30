-- Small additions for the diary.
--
-- Keep the published kilocalorie figure alongside kilojoules in diary
-- snapshots and custom foods. Converting kJ to kcal on the fly would drift
-- from the label by a calorie or two, and the label is what people check.

alter table public.diary_entries
  add column energy_kcal numeric check (energy_kcal >= 0);

alter table public.custom_foods
  add column energy_kcal numeric check (energy_kcal >= 0);

-- A saved meal lists what's in it by name. Logging it again still works from
-- the linked items and current data; the name is only a label.
alter table public.saved_meal_items
  add column item_name text not null check (length(item_name) between 1 and 200);
