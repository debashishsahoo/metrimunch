import { emptyNutrients, NUTRIENT_KEYS, type Nutrients } from './nutrients';

export interface WeightedNutrients {
  nutrients: Nutrients;
  factor: number;
}

/**
 * Adds nutrient sets together, each multiplied by its factor (use -1 to take
 * one away). A nutrient is only known in the total if every term knows it:
 * if one part of a meal has no published fibre, the meal's fibre is unknown.
 */
export function combineNutrients(terms: WeightedNutrients[]): Nutrients {
  const total = emptyNutrients();
  if (terms.length === 0) return total;
  for (const key of NUTRIENT_KEYS) {
    let sum = 0;
    let known = true;
    for (const { nutrients, factor } of terms) {
      const value = nutrients[key];
      if (value === null) {
        known = false;
        break;
      }
      sum += value * factor;
    }
    total[key] = known ? sum : null;
  }
  return total;
}

export function subtractNutrients(a: Nutrients, b: Nutrients): Nutrients {
  return combineNutrients([
    { nutrients: a, factor: 1 },
    { nutrients: b, factor: -1 },
  ]);
}
