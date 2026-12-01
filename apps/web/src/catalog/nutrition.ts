import type { Nutrients } from '@metrimunch/core';

/** The nutrient columns as they come from the database. */
export interface NutrientColumns {
  energy_kj: number | null;
  energy_kcal: number | null;
  protein_g: number | null;
  carbohydrate_g: number | null;
  sugars_g: number | null;
  fat_total_g: number | null;
  fat_saturated_g: number | null;
  fibre_g: number | null;
  sodium_mg: number | null;
}

export const nutrientColumnList =
  'energy_kj, energy_kcal, protein_g, carbohydrate_g, sugars_g, fat_total_g, fat_saturated_g, fibre_g, sodium_mg';

export function toNutrients(row: NutrientColumns): Nutrients {
  return {
    energyKj: row.energy_kj,
    energyKcal: row.energy_kcal,
    proteinG: row.protein_g,
    carbohydrateG: row.carbohydrate_g,
    sugarsG: row.sugars_g,
    fatTotalG: row.fat_total_g,
    fatSaturatedG: row.fat_saturated_g,
    fibreG: row.fibre_g,
    sodiumMg: row.sodium_mg,
  };
}
