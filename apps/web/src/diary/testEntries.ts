import { emptyNutrients } from '@metrimunch/core';
import type { CustomFood, DiaryEntry } from './model';

/** Diary records for tests. */

let counter = 0;
const uuid = () => {
  counter += 1;
  return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`;
};

export function testEntry(overrides: Partial<DiaryEntry> = {}): DiaryEntry {
  return {
    id: uuid(),
    date: '2026-12-01',
    slot: 'lunch',
    item: null,
    selections: [],
    itemName: 'Burrito Bowl',
    quantity: 1,
    quantityDescription: null,
    nutrients: { ...emptyNutrients(), energyKj: 2760, energyKcal: 659, proteinG: 43.8 },
    priceCents: 1690,
    standardDrinks: null,
    status: 'official',
    isComplete: false,
    loggedAt: '2026-12-01T01:00:00.000Z',
    ...overrides,
  };
}

export function testFood(overrides: Partial<CustomFood> = {}): CustomFood {
  return {
    id: uuid(),
    name: 'Toast with peanut butter',
    brand: null,
    servingQuantity: 60,
    servingUnit: 'g',
    servingDescription: '1 slice',
    nutrients: { ...emptyNutrients(), energyKj: 1050, energyKcal: 251, proteinG: 9 },
    notes: null,
    ...overrides,
  };
}
