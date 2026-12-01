/**
 * Alcohol comparisons are made per Australian standard drink (10 g of
 * alcohol), the unit printed on every container. Results are null when the
 * input is missing or the drink contains no alcohol.
 */

function perStandardDrink(value: number | null, standardDrinks: number | null): number | null {
  if (value === null || standardDrinks === null || !(standardDrinks > 0)) return null;
  return value / standardDrinks;
}

/** Cents per standard drink, e.g. a $5.00 can with 1.4 standard drinks → 357 c. */
export function pricePerStandardDrinkCents(
  priceCents: number | null,
  standardDrinks: number | null,
): number | null {
  return perStandardDrink(priceCents, standardDrinks);
}

/** Kilocalories per standard drink. */
export function kcalPerStandardDrink(
  energyKcal: number | null,
  standardDrinks: number | null,
): number | null {
  return perStandardDrink(energyKcal, standardDrinks);
}
