import { describe, expect, it } from 'vitest';
import { calculateMeal } from '../customisation/calculate';
import { defaultSelection, setQuantity } from '../customisation/selection';
import { emptyNutrients, type Nutrients } from '../nutrition/nutrients';
import { bowl } from '../optimiser/testMenus';
import { dayTotals } from './day';
import { rescaleSnapshot, snapshotFromMeal, snapshotFromServing } from './snapshot';
import { progress, targetsOn, type DailyTargets } from './targets';

const full = (energyKcal: number, proteinG: number): Nutrients => ({
  energyKj: energyKcal * 4.184,
  energyKcal,
  proteinG,
  carbohydrateG: 10,
  sugarsG: 2,
  fatTotalG: 5,
  fatSaturatedG: 1,
  fibreG: 3,
  sodiumMg: 300,
});

describe('snapshots', () => {
  it('takes a restaurant order with its price and weakest status', () => {
    const model = bowl();
    const meal = calculateMeal(model, setQuantity(defaultSelection(model), 'rice', 0));
    const snapshot = snapshotFromMeal(meal, 2);
    expect(snapshot.nutrients.energyKcal).toBeCloseTo((659 - 217) * 2);
    expect(snapshot.priceCents).toBe(1690 * 2);
    // Leaving out rice uses an estimated figure.
    expect(snapshot.status).toBe('estimated');
  });

  it('marks an order incomplete when a change has no published figures', () => {
    const model = bowl();
    const meal = calculateMeal(model, setQuantity(defaultSelection(model), 'mystery-sauce', 1));
    const snapshot = snapshotFromMeal(meal, 1);
    expect(snapshot.isComplete).toBe(false);
    expect(snapshot.status).toBe('official');
  });

  it('scales a product by serves, including price and standard drinks', () => {
    const snapshot = snapshotFromServing(full(150, 1.5), 2, {
      pricePerServingCents: 500,
      standardDrinksPerServing: 1.4,
      status: 'official',
    });
    expect(snapshot.nutrients.energyKcal).toBe(300);
    expect(snapshot.priceCents).toBe(1000);
    expect(snapshot.standardDrinks).toBeCloseTo(2.8);
    expect(snapshot.isComplete).toBe(true);
  });

  it('rescales when the quantity is edited', () => {
    const snapshot = snapshotFromServing(full(150, 1.5), 2, {
      pricePerServingCents: 500,
      standardDrinksPerServing: null,
      status: 'official',
    });
    const one = rescaleSnapshot(snapshot, 2, 1);
    expect(one.nutrients.energyKcal).toBe(150);
    expect(one.priceCents).toBe(500);
    expect(one.standardDrinks).toBeNull();
  });
});

describe('dayTotals', () => {
  it('adds up known values and counts the gaps', () => {
    const totals = dayTotals([
      { nutrients: full(500, 30), priceCents: 1200, standardDrinks: null },
      {
        nutrients: { ...emptyNutrients(), energyKcal: 150, proteinG: 1.5 },
        priceCents: null,
        standardDrinks: 1.4,
      },
    ]);
    expect(totals.nutrients.energyKcal).toEqual({ value: 650, missing: 0 });
    expect(totals.nutrients.fibreG).toEqual({ value: 3, missing: 1 });
    expect(totals.priceCents).toEqual({ value: 1200, missing: 1 });
    expect(totals.standardDrinks).toBeCloseTo(1.4);
    expect(totals.entries).toBe(2);
  });

  it('is zero, not unknown, for an empty day', () => {
    expect(dayTotals([]).nutrients.proteinG).toEqual({ value: 0, missing: 0 });
  });
});

describe('targets', () => {
  const base: Omit<DailyTargets, 'effectiveFrom' | 'proteinG'> = {
    energyKj: 8700,
    carbohydrateG: null,
    fatTotalG: null,
    fibreG: null,
    sodiumMg: null,
    budgetCents: null,
  };
  const history: DailyTargets[] = [
    { ...base, effectiveFrom: '2026-11-01', proteinG: 120 },
    { ...base, effectiveFrom: '2026-12-01', proteinG: 150 },
  ];

  it('uses the targets in force on each day', () => {
    expect(targetsOn('2026-10-31', history)).toBeNull();
    expect(targetsOn('2026-11-30', history)?.proteinG).toBe(120);
    expect(targetsOn('2026-12-01', history)?.proteinG).toBe(150);
    expect(targetsOn('2027-01-15', [...history].reverse())?.proteinG).toBe(150);
  });

  it('measures progress only against a real target', () => {
    expect(progress(60, 120)).toBe(0.5);
    expect(progress(60, null)).toBeNull();
    expect(progress(-5, 100)).toBe(0);
  });
});
