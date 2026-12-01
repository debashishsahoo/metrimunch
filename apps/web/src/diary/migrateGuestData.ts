import { supabase } from '@/lib/supabase';
import type { DiaryEntry, ItemRef, SavedMeal } from './model';
import type { LocalDiaryStore } from './store/local';
import { entryRow, foodRow, mealRows, targetsRow } from './store/remote';
import type { GuestData } from './store/types';

export interface MigrationResult {
  entries: number;
  customFoods: number;
  savedMeals: number;
  targets: number;
}

/** Catalog ids that still exist; a guest may have logged something since removed. */
async function existingIds(table: 'product_variants' | 'menu_item_variants', ids: string[]) {
  if (ids.length === 0) return new Set<string>();
  const { data, error } = await supabase
    .from(table)
    .select('id')
    .in('id', [...new Set(ids)]);
  if (error) throw error;
  return new Set(data.map((row) => row.id));
}

function idsOf(refs: (ItemRef | null)[], kind: ItemRef['kind']): string[] {
  return refs.flatMap((ref) => (ref?.kind === kind ? [ref.id] : []));
}

/**
 * Removes links to catalog items that no longer exist. Diary entries keep
 * their snapshot and lose only the link; saved meal items can't be logged
 * without one, so they're dropped (and a meal left empty is dropped too).
 */
export async function withoutMissingLinks(data: GuestData): Promise<GuestData> {
  const refs = [
    ...data.entries.map((entry) => entry.item),
    ...data.savedMeals.flatMap((meal) => meal.items.map((item) => item.item)),
  ];
  const [products, menus] = await Promise.all([
    existingIds('product_variants', idsOf(refs, 'product')),
    existingIds('menu_item_variants', idsOf(refs, 'menu')),
  ]);
  const foods = new Set(data.customFoods.map((food) => food.id));
  const exists = (ref: ItemRef) =>
    ref.kind === 'product'
      ? products.has(ref.id)
      : ref.kind === 'menu'
        ? menus.has(ref.id)
        : foods.has(ref.id);

  const entries: DiaryEntry[] = data.entries.map((entry) =>
    entry.item && !exists(entry.item) ? { ...entry, item: null, selections: [] } : entry,
  );
  const savedMeals: SavedMeal[] = data.savedMeals.flatMap((meal) => {
    const items = meal.items.filter((item) => exists(item.item));
    return items.length > 0 ? [{ ...meal, items }] : [];
  });
  return { ...data, entries, savedMeals };
}

/**
 * Moves a guest's diary into their account, then clears it from the device.
 *
 * Everything is upserted on the ids created on the device, so if this is
 * interrupted and runs again nothing is duplicated. The device copy is only
 * cleared after every upload has succeeded.
 */
export async function migrateGuestData(
  local: LocalDiaryStore,
  userId: string,
): Promise<MigrationResult | null> {
  const stored = await local.everything();
  const total =
    stored.entries.length +
    stored.customFoods.length +
    stored.savedMeals.length +
    stored.targets.length;
  if (total === 0) return null;

  const data = await withoutMissingLinks(stored);

  // Custom foods first: entries and saved meals refer to them.
  if (data.customFoods.length > 0) {
    const { error } = await supabase
      .from('custom_foods')
      .upsert(data.customFoods.map((food) => foodRow(food, userId)));
    if (error) throw error;
  }
  if (data.entries.length > 0) {
    const { error } = await supabase
      .from('diary_entries')
      .upsert(data.entries.map((entry) => entryRow(entry, userId)));
    if (error) throw error;
  }
  if (data.savedMeals.length > 0) {
    const rows = data.savedMeals.map((meal) => mealRows(meal, userId));
    const meals = await supabase.from('saved_meals').upsert(rows.map((row) => row.meal));
    if (meals.error) throw meals.error;
    const items = await supabase.from('saved_meal_items').upsert(rows.flatMap((row) => row.items));
    if (items.error) throw items.error;
  }
  if (data.targets.length > 0) {
    // Targets already in the account for the same start date win: they were set deliberately there.
    const { error } = await supabase.from('daily_targets').upsert(
      data.targets.map((targets) => targetsRow(targets, userId)),
      { onConflict: 'user_id,effective_from', ignoreDuplicates: true },
    );
    if (error) throw error;
  }

  await local.clear();
  return {
    entries: data.entries.length,
    customFoods: data.customFoods.length,
    savedMeals: data.savedMeals.length,
    targets: data.targets.length,
  };
}
