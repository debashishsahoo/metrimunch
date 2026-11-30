import { calculateMeal, defaultSelection, sameSelection, type Selection } from '@metrimunch/core';
import { buildMenuModel } from '@/catalog/menu';
import { fetchMenuItems } from '@/catalog/menuLoader';
import { supabase } from '@/lib/supabase';
import {
  catalogServingColumns,
  entryFromCustomFood,
  entryFromMeal,
  entryFromServing,
  toCatalogServing,
  type CatalogServing,
  type Placement,
} from './logging';
import type { CustomFood, DiaryEntry, ItemRef, SavedMeal } from './model';

/** Products from the catalog view, for logging saved meals. */
async function fetchProducts(variantIds: string[]): Promise<Map<string, CatalogServing>> {
  if (variantIds.length === 0) return new Map();
  const { data, error } = await supabase
    .from('catalog_entries')
    .select(catalogServingColumns)
    .in('entry_id', variantIds);
  if (error) throw error;
  const servings = data.flatMap((row) => {
    const serving = toCatalogServing(row);
    return serving ? [serving] : [];
  });
  return new Map(servings.map((serving) => [serving.variantId, serving]));
}

export interface MealLogResult {
  entries: DiaryEntry[];
  /** Items that couldn't be logged because they're no longer available. */
  skipped: string[];
}

/**
 * Logs a saved meal again from current data, so it picks up today's prices
 * and any corrected nutrition. Items that have left the catalog are skipped
 * and named, never guessed.
 */
export async function entriesForSavedMeal(
  placement: Placement,
  meal: SavedMeal,
  customFoods: CustomFood[],
): Promise<MealLogResult> {
  const ids = (kind: ItemRef['kind']) =>
    meal.items.flatMap((item) => (item.item.kind === kind ? [item.item.id] : []));
  const [menus, products] = await Promise.all([
    fetchMenuItems(ids('menu')),
    fetchProducts(ids('product')),
  ]);
  const menuById = new Map(menus.map((menu) => [menu.variantId, menu]));
  const foodById = new Map(customFoods.map((food) => [food.id, food]));

  const entries: DiaryEntry[] = [];
  const skipped: string[] = [];
  for (const item of meal.items) {
    const { kind, id } = item.item;
    if (kind === 'menu') {
      const menu = menuById.get(id);
      if (!menu) {
        skipped.push(item.itemName);
        continue;
      }
      const model = buildMenuModel(menu.menu, menu.menu.places[0]?.key ?? null);
      const selection: Selection = Object.fromEntries(
        item.selections.map(({ optionId, quantity }) => [optionId, quantity]),
      );
      const calculated = calculateMeal(model, selection);
      if (calculated.problems.length > 0 || !calculated.anchor) {
        // The menu has changed so this order isn't possible any more.
        skipped.push(item.itemName);
        continue;
      }
      entries.push(
        entryFromMeal(placement, {
          variantId: id,
          itemName: item.itemName,
          selection,
          meal: calculated,
          quantity: item.quantity,
          customised: !sameSelection(selection, defaultSelection(model)),
        }),
      );
    } else if (kind === 'product') {
      const product = products.get(id);
      if (product) entries.push(entryFromServing(placement, product, item.quantity));
      else skipped.push(item.itemName);
    } else {
      const food = foodById.get(id);
      if (food) entries.push(entryFromCustomFood(placement, food, item.quantity));
      else skipped.push(item.itemName);
    }
  }
  return { entries, skipped };
}
