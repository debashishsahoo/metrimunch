/**
 * Value-for-money metrics. Prices are integer cents throughout; results are
 * null whenever an input is missing or a division would be meaningless, so
 * callers can show "not available" instead of a misleading number.
 */

function isUsable(value: number | null | undefined): value is number {
  return value !== null && value !== undefined && Number.isFinite(value);
}

/** Grams of protein per Australian dollar. */
export function proteinPerDollar(
  proteinG: number | null,
  priceCents: number | null,
): number | null {
  if (!isUsable(proteinG) || !isUsable(priceCents) || priceCents <= 0) return null;
  return proteinG / (priceCents / 100);
}

/** Cost in cents of 10 g of protein. */
export function costPer10gProtein(
  proteinG: number | null,
  priceCents: number | null,
): number | null {
  if (!isUsable(proteinG) || !isUsable(priceCents) || proteinG <= 0) return null;
  return (priceCents / proteinG) * 10;
}
