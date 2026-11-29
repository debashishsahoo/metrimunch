import { NUTRIENT_KEYS, type Nutrients } from './nutrients';
import type { QuantityUnit } from '../units/quantity';

export type NutritionBasis = 'per_serving' | 'per_100g' | 'per_100ml';

/** Multiplies every published nutrient by a factor, leaving missing ones missing. */
export function scaleNutrients(nutrients: Nutrients, factor: number): Nutrients {
  if (!Number.isFinite(factor) || factor < 0) {
    throw new RangeError(`Scale factor must be a non-negative number, got ${String(factor)}.`);
  }
  const scaled = { ...nutrients };
  for (const key of NUTRIENT_KEYS) {
    const value = nutrients[key];
    scaled[key] = value === null ? null : value * factor;
  }
  return scaled;
}

/**
 * The factor that converts per-100 values to an amount of food. Returns null
 * when the units don't match the basis (grams against a per-100 ml panel, or
 * a count of items), because converting would need a density we don't have.
 */
export function per100Factor(
  basis: NutritionBasis,
  amount: number,
  unit: QuantityUnit,
): number | null {
  if (basis === 'per_100g' && unit === 'g') return amount / 100;
  if (basis === 'per_100ml' && unit === 'ml') return amount / 100;
  return null;
}

/** Converts per-100 values to a serving, or returns null if that isn't possible. */
export function per100ToServing(
  per100: Nutrients,
  basis: NutritionBasis,
  servingAmount: number,
  servingUnit: QuantityUnit,
): Nutrients | null {
  const factor = per100Factor(basis, servingAmount, servingUnit);
  return factor === null ? null : scaleNutrients(per100, factor);
}

/** Converts a serving's values to per-100 g or ml, given the serving's weight or volume. */
export function servingToPer100(serving: Nutrients, servingAmount: number): Nutrients | null {
  if (!(servingAmount > 0)) return null;
  return scaleNutrients(serving, 100 / servingAmount);
}
