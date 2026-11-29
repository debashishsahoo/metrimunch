/**
 * Australian standard drinks. One standard drink contains 10 g of pure
 * alcohol (Australian Government Department of Health). Ethanol density is
 * 0.789 g/ml.
 */

export const ETHANOL_DENSITY_G_PER_ML = 0.789;
export const GRAMS_ALCOHOL_PER_STANDARD_DRINK = 10;

/** Energy from ethanol (Food Standards Code Schedule 11): 29 kJ per gram. */
export const KJ_PER_GRAM_ALCOHOL = 29;

export function gramsOfAlcohol(volumeMl: number, abvPercent: number): number {
  return volumeMl * (abvPercent / 100) * ETHANOL_DENSITY_G_PER_ML;
}

export function standardDrinks(volumeMl: number, abvPercent: number): number {
  return gramsOfAlcohol(volumeMl, abvPercent) / GRAMS_ALCOHOL_PER_STANDARD_DRINK;
}

/**
 * Energy contributed by the alcohol alone. This is a lower bound on a
 * drink's energy (it ignores carbohydrate), so any figure built on it must be
 * labelled as an estimate.
 */
export function alcoholEnergyKj(volumeMl: number, abvPercent: number): number {
  return gramsOfAlcohol(volumeMl, abvPercent) * KJ_PER_GRAM_ALCOHOL;
}
