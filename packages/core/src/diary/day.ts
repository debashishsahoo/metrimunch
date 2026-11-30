import { NUTRIENT_KEYS, type NutrientKey, type Nutrients } from '../nutrition/nutrients';

/**
 * A running total that knows when it's short. If one entry has no published
 * fibre, the day's fibre is "at least" the sum of the rest, not that sum.
 */
export interface PartialSum {
  value: number;
  /** How many entries had no value for this. */
  missing: number;
}

export interface DayTotals {
  nutrients: Record<NutrientKey, PartialSum>;
  priceCents: PartialSum;
  standardDrinks: number;
  entries: number;
}

export interface TotalsInput {
  nutrients: Nutrients;
  priceCents: number | null;
  standardDrinks: number | null;
}

function add(sum: PartialSum, value: number | null): PartialSum {
  return value === null
    ? { value: sum.value, missing: sum.missing + 1 }
    : { value: sum.value + value, missing: sum.missing };
}

export function dayTotals(entries: TotalsInput[]): DayTotals {
  const empty = (): PartialSum => ({ value: 0, missing: 0 });
  const nutrients = Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, empty()])) as Record<
    NutrientKey,
    PartialSum
  >;
  let priceCents = empty();
  let standardDrinks = 0;

  for (const entry of entries) {
    for (const key of NUTRIENT_KEYS) nutrients[key] = add(nutrients[key], entry.nutrients[key]);
    priceCents = add(priceCents, entry.priceCents);
    // Food has no standard drinks; only drinks with a known figure count.
    standardDrinks += entry.standardDrinks ?? 0;
  }
  return { nutrients, priceCents, standardDrinks, entries: entries.length };
}
