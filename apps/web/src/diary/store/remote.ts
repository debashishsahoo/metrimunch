import { NUTRIENT_KEYS, type Nutrients } from '@metrimunch/core';
import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import {
  customFoodSchema,
  diaryEntrySchema,
  savedMealSchema,
  targetsSchema,
  type CustomFood,
  type DiaryEntry,
  type ItemRef,
  type SavedMeal,
  type Targets,
} from '../model';
import type { DiaryStore } from './types';

type Tables = Database['public']['Tables'];
type EntryRow = Tables['diary_entries']['Row'];
type FoodRow = Tables['custom_foods']['Row'];
type TargetsRow = Tables['daily_targets']['Row'];

/** The database's nutrient columns, by the app's nutrient names. */
const columns: Record<keyof Nutrients, keyof EntryRow & keyof FoodRow> = {
  energyKj: 'energy_kj',
  energyKcal: 'energy_kcal',
  proteinG: 'protein_g',
  carbohydrateG: 'carbohydrate_g',
  sugarsG: 'sugars_g',
  fatTotalG: 'fat_total_g',
  fatSaturatedG: 'fat_saturated_g',
  fibreG: 'fibre_g',
  sodiumMg: 'sodium_mg',
};

function nutrientsFrom(row: EntryRow | FoodRow): Nutrients {
  return Object.fromEntries(
    NUTRIENT_KEYS.map((key) => [key, row[columns[key]] as number | null]),
  ) as unknown as Nutrients;
}

function nutrientColumns(nutrients: Nutrients) {
  return Object.fromEntries(NUTRIENT_KEYS.map((key) => [columns[key], nutrients[key]]));
}

interface RefColumns {
  product_variant_id: string | null;
  menu_item_variant_id: string | null;
  custom_food_id: string | null;
}

function refColumns(item: ItemRef | null): RefColumns {
  return {
    product_variant_id: item?.kind === 'product' ? item.id : null,
    menu_item_variant_id: item?.kind === 'menu' ? item.id : null,
    custom_food_id: item?.kind === 'custom' ? item.id : null,
  };
}

function refFrom(row: RefColumns): ItemRef | null {
  if (row.product_variant_id) return { kind: 'product', id: row.product_variant_id };
  if (row.menu_item_variant_id) return { kind: 'menu', id: row.menu_item_variant_id };
  if (row.custom_food_id) return { kind: 'custom', id: row.custom_food_id };
  return null;
}

/** Selections are stored as [{ option_id, quantity }], matching the database comment. */
function selectionsFrom(value: unknown): { optionId: string; quantity: number }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) return [];
    const { option_id: optionId, quantity } = entry as Record<string, unknown>;
    return typeof optionId === 'string' && typeof quantity === 'number'
      ? [{ optionId, quantity }]
      : [];
  });
}

function selectionsColumn(selections: DiaryEntry['selections']) {
  return selections.map(({ optionId, quantity }) => ({ option_id: optionId, quantity }));
}

function entryFrom(row: EntryRow): DiaryEntry {
  return diaryEntrySchema.parse({
    id: row.id,
    date: row.entry_date,
    slot: row.meal_slot,
    item: refFrom(row),
    selections: selectionsFrom(row.selections),
    itemName: row.item_name,
    quantity: row.quantity,
    quantityDescription: row.quantity_description,
    nutrients: nutrientsFrom(row),
    priceCents: row.price_cents,
    standardDrinks: row.standard_drinks,
    status: row.snapshot_verification,
    isComplete: row.snapshot_is_complete,
    loggedAt: row.logged_at,
  });
}

export function entryRow(entry: DiaryEntry, userId: string) {
  return {
    id: entry.id,
    user_id: userId,
    entry_date: entry.date,
    meal_slot: entry.slot,
    ...refColumns(entry.item),
    selections: selectionsColumn(entry.selections),
    item_name: entry.itemName,
    quantity: entry.quantity,
    quantity_description: entry.quantityDescription,
    ...nutrientColumns(entry.nutrients),
    price_cents: entry.priceCents,
    standard_drinks: entry.standardDrinks,
    snapshot_verification: entry.status,
    snapshot_is_complete: entry.isComplete,
    logged_at: entry.loggedAt,
  };
}

function foodFrom(row: FoodRow): CustomFood {
  return customFoodSchema.parse({
    id: row.id,
    name: row.name,
    brand: row.brand_text,
    servingQuantity: row.serving_quantity,
    servingUnit: row.serving_unit,
    servingDescription: row.serving_description,
    nutrients: nutrientsFrom(row),
    notes: row.notes,
  });
}

export function foodRow(food: CustomFood, userId: string) {
  return {
    id: food.id,
    user_id: userId,
    name: food.name,
    brand_text: food.brand,
    serving_quantity: food.servingQuantity,
    serving_unit: food.servingUnit,
    serving_description: food.servingDescription,
    ...nutrientColumns(food.nutrients),
    notes: food.notes,
  };
}

function targetsFrom(row: TargetsRow): Targets {
  return targetsSchema.parse({
    effectiveFrom: row.effective_from,
    energyKj: row.energy_kj,
    proteinG: row.protein_g,
    carbohydrateG: row.carbohydrate_g,
    fatTotalG: row.fat_total_g,
    fibreG: row.fibre_g,
    sodiumMg: row.sodium_mg,
    budgetCents: row.budget_cents,
  });
}

export function targetsRow(targets: Targets, userId: string) {
  return {
    user_id: userId,
    effective_from: targets.effectiveFrom,
    energy_kj: targets.energyKj,
    protein_g: targets.proteinG,
    carbohydrate_g: targets.carbohydrateG,
    fat_total_g: targets.fatTotalG,
    fibre_g: targets.fibreG,
    sodium_mg: targets.sodiumMg,
    budget_cents: targets.budgetCents,
  };
}

export function mealRows(meal: SavedMeal, userId: string) {
  return {
    meal: { id: meal.id, user_id: userId, name: meal.name },
    items: meal.items.map((item, index) => ({
      id: item.id,
      saved_meal_id: meal.id,
      user_id: userId,
      ...refColumns(item.item),
      item_name: item.itemName,
      selections: selectionsColumn(item.selections),
      quantity: item.quantity,
      sort_order: index,
    })),
  };
}

/**
 * A signed-in person's diary. Row-level security limits every query to the
 * owner's rows; the user id is still set explicitly so inserts pass the
 * policies' checks.
 */
export class RemoteDiaryStore implements DiaryStore {
  constructor(readonly owner: string) {}

  async entriesOn(date: string): Promise<DiaryEntry[]> {
    const { data, error } = await supabase
      .from('diary_entries')
      .select('*')
      .eq('entry_date', date)
      .order('logged_at');
    if (error) throw error;
    return data.map(entryFrom);
  }

  async recentEntries(limit: number): Promise<DiaryEntry[]> {
    const { data, error } = await supabase
      .from('diary_entries')
      .select('*')
      .order('logged_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data.map(entryFrom);
  }

  async addEntries(entries: DiaryEntry[]): Promise<void> {
    if (entries.length === 0) return;
    const { error } = await supabase
      .from('diary_entries')
      .upsert(entries.map((entry) => entryRow(entry, this.owner)));
    if (error) throw error;
  }

  async updateEntry(entry: DiaryEntry): Promise<void> {
    await this.addEntries([entry]);
  }

  async deleteEntry(id: string): Promise<void> {
    const { error } = await supabase.from('diary_entries').delete().eq('id', id);
    if (error) throw error;
  }

  async customFoods(): Promise<CustomFood[]> {
    const { data, error } = await supabase.from('custom_foods').select('*').order('name');
    if (error) throw error;
    return data.map(foodFrom);
  }

  async saveCustomFood(food: CustomFood): Promise<void> {
    const { error } = await supabase.from('custom_foods').upsert(foodRow(food, this.owner));
    if (error) throw error;
  }

  async deleteCustomFood(id: string): Promise<void> {
    const { error } = await supabase.from('custom_foods').delete().eq('id', id);
    if (error) throw error;
  }

  async savedMeals(): Promise<SavedMeal[]> {
    const { data, error } = await supabase
      .from('saved_meals')
      .select(
        'id, name, items:saved_meal_items(id, item_name, product_variant_id, menu_item_variant_id, custom_food_id, selections, quantity, sort_order)',
      )
      .order('name');
    if (error) throw error;
    return data.flatMap((meal) => {
      const parsed = savedMealSchema.safeParse({
        id: meal.id,
        name: meal.name,
        items: [...meal.items]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((item) => ({
            id: item.id,
            item: refFrom(item),
            itemName: item.item_name,
            selections: selectionsFrom(item.selections),
            quantity: item.quantity,
          })),
      });
      // A meal whose items have all been removed from the catalog can't be logged again.
      return parsed.success ? [parsed.data] : [];
    });
  }

  async saveMeal(meal: SavedMeal): Promise<void> {
    const rows = mealRows(meal, this.owner);
    const saved = await supabase.from('saved_meals').upsert(rows.meal);
    if (saved.error) throw saved.error;
    const items = await supabase.from('saved_meal_items').upsert(rows.items);
    if (items.error) {
      // Don't leave an empty meal behind.
      await supabase.from('saved_meals').delete().eq('id', meal.id);
      throw items.error;
    }
  }

  async deleteMeal(id: string): Promise<void> {
    const { error } = await supabase.from('saved_meals').delete().eq('id', id);
    if (error) throw error;
  }

  async targets(): Promise<Targets[]> {
    const { data, error } = await supabase.from('daily_targets').select('*');
    if (error) throw error;
    return data.map(targetsFrom);
  }

  async saveTargets(targets: Targets): Promise<void> {
    const { error } = await supabase
      .from('daily_targets')
      .upsert(targetsRow(targets, this.owner), { onConflict: 'user_id,effective_from' });
    if (error) throw error;
  }
}
