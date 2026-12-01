import { scaleNutrients } from '../nutrition/scale';
import type { Nutrients } from '../nutrition/nutrients';

/**
 * The basis a comparison is made on. Comparing a 170 g yoghurt with a 455 g
 * bowl per serve says something different from comparing them per 100 g or
 * per dollar, so every comparison names its basis.
 */
export type ComparisonBasis = 'per_serving' | 'per_100' | 'per_dollar';

export interface Comparable {
  perServing: Nutrients;
  servingQuantity: number | null;
  servingUnit: 'g' | 'ml' | 'each' | null;
  pricePerServingCents: number | null;
}

export const basisLabels: Record<ComparisonBasis, string> = {
  per_serving: 'Per serve',
  per_100: 'Per 100 g or ml',
  per_dollar: 'Per dollar spent',
};

/** One item's nutrients on the chosen basis, or null if that basis can't be computed for it. */
export function onBasis(item: Comparable, basis: ComparisonBasis): Nutrients | null {
  switch (basis) {
    case 'per_serving':
      return item.perServing;
    case 'per_100':
      if (
        item.servingUnit === 'each' ||
        item.servingUnit === null ||
        !(item.servingQuantity && item.servingQuantity > 0)
      ) {
        return null;
      }
      return scaleNutrients(item.perServing, 100 / item.servingQuantity);
    case 'per_dollar':
      if (item.pricePerServingCents === null || item.pricePerServingCents <= 0) return null;
      return scaleNutrients(item.perServing, 100 / item.pricePerServingCents);
  }
}

/**
 * Whether a set of items can be compared fairly on a basis. Per 100 only makes
 * sense when all items are measured the same way; 100 g of yoghurt and 100 ml
 * of beer aren't the same amount of anything.
 */
export function comparabilityNote(items: Comparable[], basis: ComparisonBasis): string | null {
  if (basis !== 'per_100') return null;
  const units = new Set(
    items.map((item) => item.servingUnit).filter((unit) => unit === 'g' || unit === 'ml'),
  );
  if (units.size > 1)
    return 'These items mix grams and millilitres, so per-100 figures aren’t directly comparable.';
  return null;
}
