import {
  snapshotFromMeal,
  snapshotFromServing,
  standardDrinks,
  type CustomisedMeal,
  type Selection,
  type Snapshot,
} from '@metrimunch/core';
import { nutrientColumnList, toNutrients, type NutrientColumns } from '@/catalog/nutrition';
import type { Database } from '@/lib/database.types';
import { formatNumber, formatQuantity } from '@/lib/format';
import type { CustomFood, DiaryEntry, ItemRef, MealSlot } from './model';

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
