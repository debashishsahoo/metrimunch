import { NUTRIENT_KEYS, type NutrientKey, type Nutrients } from '../nutrition/nutrients';

/**
 * The search keeps running totals as plain number arrays, one slot per metric,
 * because it builds millions of them. NaN marks a value that isn't known.
 */
export type Metric = NutrientKey | 'priceCents';
export type Totals = number[];

export const METRICS: readonly Metric[] = [...NUTRIENT_KEYS, 'priceCents'];
const INDEX = new Map(METRICS.map((metric, index) => [metric, index]));

export function slot(metric: Metric): number {
  const index = INDEX.get(metric);
  if (index === undefined) throw new Error(`Unknown metric ${metric}`);
  return index;
}

export const KCAL = slot('energyKcal');
export const PROTEIN = slot('proteinG');
export const PRICE = slot('priceCents');

export function zeroTotals(): Totals {
  return METRICS.map(() => 0);
}

export function toTotals(nutrients: Nutrients | null, priceCents: number | null): Totals {
  return METRICS.map((metric) => {
    const value = metric === 'priceCents' ? priceCents : (nutrients?.[metric] ?? null);
    return value ?? Number.NaN;
  });
}

export function addInto(target: Totals, change: Totals): void {
  for (let i = 0; i < target.length; i++) target[i] = (target[i] ?? 0) + (change[i] ?? 0);
}

export function subtractInto(target: Totals, change: Totals): void {
  for (let i = 0; i < target.length; i++) target[i] = (target[i] ?? 0) - (change[i] ?? 0);
}

/** Reads a slot; the arrays are always full length, so a missing slot is a bug. */
export function at(totals: Totals, index: number): number {
  return totals[index] ?? Number.NaN;
}
