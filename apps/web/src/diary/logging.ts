import {
  calculateMeal,
  defaultSelection,
  sameSelection,
  snapshotFromMeal,
  snapshotFromServing,
  standardDrinks,
  type CustomisedMeal,
  type Selection,
  type Snapshot,
} from '@metrimunch/core';
import { buildMenuModel } from '@/catalog/menu';
import { fetchMenuItems } from '@/catalog/menuLoader';
import { nutrientColumnList, toNutrients, type NutrientColumns } from '@/catalog/nutrition';
import type { Database } from '@/lib/database.types';
import { formatNumber, formatQuantity } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { CustomFood, DiaryEntry, ItemRef, MealSlot, SavedMeal } from './model';

/** Where in the diary a new entry goes. */
export interface Placement {
  date: string;
  slot: MealSlot;
}

/** A sensible meal for the time of day, which people can change. */
export function slotForTime(now = new Date()): MealSlot {
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (minutes < 10 * 60 + 30) return 'breakfast';
  if (minutes < 15 * 60) return 'lunch';
  if (minutes < 17 * 60) return 'snack';
  if (minutes < 21 * 60 + 30) return 'dinner';
  return 'snack';
}

function newEntry(
  placement: Placement,
  details: {
    item: ItemRef | null;
    selections: DiaryEntry['selections'];
    itemName: string;
    quantity: number;
    quantityDescription: string | null;
    snapshot: Snapshot;
  },
): DiaryEntry {
  const { snapshot } = details;
  return {
    id: crypto.randomUUID(),
    date: placement.date,
    slot: placement.slot,
    item: details.item,
    selections: details.selections,
    itemName: details.itemName,
    quantity: details.quantity,
    quantityDescription: details.quantityDescription,
    nutrients: snapshot.nutrients,
    priceCents: snapshot.priceCents,
    standardDrinks: snapshot.standardDrinks,
    status: snapshot.status,
    isComplete: snapshot.isComplete,
    loggedAt: new Date().toISOString(),
  };
}

function selectionList(selection: Selection): DiaryEntry['selections'] {
  return Object.entries(selection)
    .filter(([, quantity]) => quantity > 0)
    .map(([optionId, quantity]) => ({ optionId, quantity }));
}

function servesText(serves: number): string {
  return serves === 1 ? '1 serve' : `${formatNumber(serves, 2)} serves`;
}

/** A restaurant order as built in the customiser. */
export function entryFromMeal(
  placement: Placement,
  order: {
    variantId: string;
    itemName: string;
    selection: Selection;
    meal: CustomisedMeal;
    quantity: number;
    customised: boolean;
  },
): DiaryEntry {
  return newEntry(placement, {
    item: { kind: 'menu', id: order.variantId },
    selections: selectionList(order.selection),
    itemName: order.itemName,
    quantity: order.quantity,
    quantityDescription: order.customised ? 'Customised' : null,
    snapshot: snapshotFromMeal(order.meal, order.quantity),
  });
}

/**
 * One serve of something from the catalog: a packaged product or drink, or a
 * restaurant item's standard order.
 */
export interface CatalogServing {
  kind: 'product' | 'menu';
  variantId: string;
  itemName: string;
  perServing: DiaryEntry['nutrients'];
  serving: { quantity: number; unit: 'g' | 'ml' | 'each' } | null;
  pricePerServingCents: number | null;
  abvPercent: number | null;
  status: Snapshot['status'];
}

export function entryFromServing(
  placement: Placement,
  product: CatalogServing,
  serves: number,
): DiaryEntry {
  // Worked out from the serve, not the container: a glass from a bottle isn't the bottle.
  const drinksPerServe =
    product.abvPercent !== null && product.serving?.unit === 'ml'
      ? standardDrinks(product.serving.quantity, product.abvPercent)
      : null;
  const amount =
    product.serving && product.serving.unit !== 'each'
      ? formatQuantity(product.serving.quantity * serves, product.serving.unit)
      : servesText(serves);
  return newEntry(placement, {
    item: { kind: product.kind, id: product.variantId },
    selections: [],
    itemName: product.itemName,
    quantity: serves,
    quantityDescription: product.kind === 'menu' && serves === 1 ? null : amount,
    snapshot: snapshotFromServing(product.perServing, serves, {
      pricePerServingCents:
        product.pricePerServingCents === null ? null : Math.round(product.pricePerServingCents),
      standardDrinksPerServing: drinksPerServe,
      status: product.status,
    }),
  });
}

export function entryFromCustomFood(
  placement: Placement,
  food: CustomFood,
  serves: number,
): DiaryEntry {
  return newEntry(placement, {
    item: { kind: 'custom', id: food.id },
    selections: [],
    itemName: food.name,
    quantity: serves,
    quantityDescription: food.servingDescription ?? servesText(serves),
    snapshot: snapshotFromServing(food.nutrients, serves, {
      pricePerServingCents: null,
      standardDrinksPerServing: null,
      // Typed in by the person, not checked by anyone.
      status: 'unverified',
    }),
  });
}

/** The same thing again, on another day or meal, as it was logged. */
export function copyEntry(placement: Placement, entry: DiaryEntry): DiaryEntry {
  return {
    ...entry,
    ...placement,
    id: crypto.randomUUID(),
    loggedAt: new Date().toISOString(),
  };
}

export const catalogServingColumns = `kind, entry_id, name, detail, serving_quantity, serving_unit, price_per_serving_cents, abv_percent, nutrition_status, ${nutrientColumnList}`;

type CatalogServingRow = Pick<
  Database['public']['Views']['catalog_entries']['Row'],
  | 'kind'
  | 'entry_id'
  | 'name'
  | 'detail'
  | 'serving_quantity'
  | 'serving_unit'
  | 'price_per_serving_cents'
  | 'abv_percent'
  | 'nutrition_status'
> &
  NutrientColumns;

/** A catalog row as something to log, or null if it has no published nutrition. */
export function toCatalogServing(row: CatalogServingRow): CatalogServing | null {
  if (!row.entry_id || !row.name || !row.kind || !row.nutrition_status) return null;
  return {
    kind: row.kind === 'restaurant' ? 'menu' : 'product',
    variantId: row.entry_id,
    itemName: row.detail && row.kind !== 'restaurant' ? `${row.name}, ${row.detail}` : row.name,
    perServing: toNutrients(row),
    serving:
      row.serving_quantity !== null && row.serving_unit !== null
        ? { quantity: row.serving_quantity, unit: row.serving_unit }
        : null,
    pricePerServingCents: row.price_per_serving_cents,
    abvPercent: row.abv_percent,
    status: row.nutrition_status,
  };
}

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
