import { z } from 'zod';

/**
 * The diary's records, as the app uses them. The same shapes are stored on
 * the device for guests and in the database for accounts. Guest data is
 * checked against these schemas every time it's read, because anything in
 * the browser's storage can have been changed outside the app.
 */

export const mealSlots = ['breakfast', 'lunch', 'dinner', 'snack', 'drink'] as const;
export type MealSlot = (typeof mealSlots)[number];

export const slotLabels: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
  drink: 'Drinks',
};

export const snapshotStatuses = [
  'official',
  'manually_verified',
  'official_derived',
  'third_party',
  'manually_collected',
  'estimated',
  'unverified',
] as const;

const id = z.uuid();
const isoDate = z.iso.date();
const amount = z.number().nonnegative().nullable();

export const nutrientsSchema = z.object({
  energyKj: amount,
  energyKcal: amount,
  proteinG: amount,
  carbohydrateG: amount,
  sugarsG: amount,
  fatTotalG: amount,
  fatSaturatedG: amount,
  fibreG: amount,
  sodiumMg: amount,
});

/** What an entry was logged from, so it can link back and be logged again. */
export const itemRefSchema = z.object({
  kind: z.enum(['product', 'menu', 'custom']),
  id,
});
export type ItemRef = z.infer<typeof itemRefSchema>;

export const selectionsSchema = z
  .array(z.object({ optionId: id, quantity: z.number().int().positive().max(20) }))
  .max(60);

export const diaryEntrySchema = z.object({
  id,
  date: isoDate,
  slot: z.enum(mealSlots),
  item: itemRefSchema.nullable(),
  selections: selectionsSchema,
  itemName: z.string().trim().min(1).max(200),
  /** Serves for products and custom foods; orders for restaurant items. */
  quantity: z.number().positive().max(1000),
  quantityDescription: z.string().max(80).nullable(),
  nutrients: nutrientsSchema,
  priceCents: z.number().int().nonnegative().nullable(),
  standardDrinks: amount,
  status: z.enum(snapshotStatuses),
  isComplete: z.boolean(),
  loggedAt: z.iso.datetime({ offset: true }),
});
export type DiaryEntry = z.infer<typeof diaryEntrySchema>;

export const customFoodSchema = z.object({
  id,
  name: z.string().trim().min(1).max(120),
  brand: z.string().trim().max(120).nullable(),
  servingQuantity: z.number().positive().max(10000),
  servingUnit: z.enum(['g', 'ml', 'each']),
  servingDescription: z.string().trim().max(120).nullable(),
  /** Per serve. */
  nutrients: nutrientsSchema,
  notes: z.string().max(500).nullable(),
});
export type CustomFood = z.infer<typeof customFoodSchema>;

export const savedMealItemSchema = z.object({
  id,
  item: itemRefSchema,
  itemName: z.string().trim().min(1).max(200),
  selections: selectionsSchema,
  quantity: z.number().positive().max(1000),
});
export type SavedMealItem = z.infer<typeof savedMealItemSchema>;

export const savedMealSchema = z.object({
  id,
  name: z.string().trim().min(1).max(120),
  items: z.array(savedMealItemSchema).min(1).max(30),
});
export type SavedMeal = z.infer<typeof savedMealSchema>;

const target = z.number().nonnegative().nullable();
export const targetsSchema = z.object({
  effectiveFrom: isoDate,
  energyKj: target,
  proteinG: target,
  carbohydrateG: target,
  fatTotalG: target,
  fibreG: target,
  sodiumMg: target,
  budgetCents: z.number().int().nonnegative().nullable(),
});
export type Targets = z.infer<typeof targetsSchema>;
