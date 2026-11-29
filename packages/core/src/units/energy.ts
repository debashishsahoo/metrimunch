/**
 * Energy conversions. Australian labels report kilojoules first, so kJ is
 * the canonical unit and kcal is derived from it unless a source states both.
 */

/** Thermochemical calorie: 1 kcal = 4.184 kJ exactly. */
export const KJ_PER_KCAL = 4.184;

export function kcalToKj(kcal: number): number {
  return kcal * KJ_PER_KCAL;
}

export function kjToKcal(kj: number): number {
  return kj / KJ_PER_KCAL;
}

/**
 * True when a stated kJ and kcal pair agree within a relative tolerance.
 * Published values are rounded (often to the nearest 10 kJ), so an exact
 * match is not expected.
 */
export function energiesAgree(kj: number, kcal: number, tolerance = 0.03): boolean {
  if (kj === 0 && kcal === 0) return true;
  const expectedKj = kcalToKj(kcal);
  return Math.abs(kj - expectedKj) / Math.max(kj, expectedKj) <= tolerance;
}
