/**
 * The core nutrients every food carries. A null value means the source did
 * not publish it; it is never treated as zero.
 */
export interface Nutrients {
  energyKj: number | null;
  energyKcal: number | null;
  proteinG: number | null;
  carbohydrateG: number | null;
  sugarsG: number | null;
  fatTotalG: number | null;
  fatSaturatedG: number | null;
  fibreG: number | null;
  sodiumMg: number | null;
}

export const NUTRIENT_KEYS = [
  'energyKj',
  'energyKcal',
  'proteinG',
  'carbohydrateG',
  'sugarsG',
  'fatTotalG',
  'fatSaturatedG',
  'fibreG',
  'sodiumMg',
] as const satisfies readonly (keyof Nutrients)[];

export type NutrientKey = (typeof NUTRIENT_KEYS)[number];

export function emptyNutrients(): Nutrients {
  return {
    energyKj: null,
    energyKcal: null,
    proteinG: null,
    carbohydrateG: null,
    sugarsG: null,
    fatTotalG: null,
    fatSaturatedG: null,
    fibreG: null,
    sodiumMg: null,
  };
}

/** Every nutrient known and zero: "no change", as opposed to unknown. */
export function zeroNutrients(): Nutrients {
  return {
    energyKj: 0,
    energyKcal: 0,
    proteinG: 0,
    carbohydrateG: 0,
    sugarsG: 0,
    fatTotalG: 0,
    fatSaturatedG: 0,
    fibreG: 0,
    sodiumMg: 0,
  };
}

/** True when any core nutrient is missing. */
export function isIncomplete(nutrients: Nutrients): boolean {
  return NUTRIENT_KEYS.some((key) => nutrients[key] === null);
}
