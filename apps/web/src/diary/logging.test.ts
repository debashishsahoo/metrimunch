import { calculateMeal, defaultSelection, emptyNutrients, setQuantity } from '@metrimunch/core';
import { describe, expect, it } from 'vitest';
import { buildMenuModel } from '@/catalog/menu';
import { bowlDetail } from '@/features/menu-item/testFixtures';
import {
  copyEntry,
  entryFromCustomFood,
  entryFromMeal,
  entryFromServing,
  slotForTime,
} from './logging';
import { testFood } from './testEntries';

const placement = { date: '2026-12-01', slot: 'lunch' as const };

describe('building diary entries', () => {
  it('snapshots a customised restaurant order', () => {
    const model = buildMenuModel(bowlDetail(), 'city');
    const selection = setQuantity(defaultSelection(model), 'extra-chicken', 1);
    const entry = entryFromMeal(placement, {
      variantId: '44444444-4444-4444-8444-444444444444',
      itemName: 'Burrito Bowl',
      selection,
      meal: calculateMeal(model, selection),
      quantity: 1,
      customised: true,
    });
    expect(entry.nutrients.energyKcal).toBeCloseTo(659 + 144);
    expect(entry.priceCents).toBe(1690 + 450);
    expect(entry.selections).toContainEqual({ optionId: 'extra-chicken', quantity: 1 });
  });

  it('works out standard drinks from the serve, not the container', () => {
    const entry = entryFromServing(
      placement,
      {
        kind: 'product',
        variantId: '55555555-5555-4555-8555-555555555555',
        itemName: 'Red wine',
        perServing: { ...emptyNutrients(), energyKcal: 125, proteinG: 0 },
        serving: { quantity: 150, unit: 'ml' },
        pricePerServingCents: 400,
        abvPercent: 13.5,
        status: 'manually_collected',
      },
      2,
    );
    // 150 ml × 13.5% × 0.789 / 10 = 1.6 per glass.
    expect(entry.standardDrinks).toBeCloseTo(3.2, 1);
    expect(entry.quantityDescription).toBe('300 ml');
    expect(entry.priceCents).toBe(800);
  });

  it('marks custom foods as the person’s own figures', () => {
    const entry = entryFromCustomFood(placement, testFood(), 1);
    expect(entry.status).toBe('unverified');
    expect(entry.quantityDescription).toBe('1 slice');
  });

  it('copies an entry to a new place with a new id', () => {
    const original = entryFromCustomFood(placement, testFood(), 1);
    const copy = copyEntry({ date: '2026-12-02', slot: 'dinner' }, original);
    expect(copy.id).not.toBe(original.id);
    expect([copy.date, copy.slot]).toEqual(['2026-12-02', 'dinner']);
    expect(copy.nutrients).toEqual(original.nutrients);
  });

  it('suggests a meal from the time of day', () => {
    expect(slotForTime(new Date(2026, 11, 1, 8, 0))).toBe('breakfast');
    expect(slotForTime(new Date(2026, 11, 1, 12, 30))).toBe('lunch');
    expect(slotForTime(new Date(2026, 11, 1, 19, 0))).toBe('dinner');
  });
});
