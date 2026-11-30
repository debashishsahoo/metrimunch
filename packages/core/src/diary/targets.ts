/**
 * Daily targets change over time ("from 1 March, 140 g protein"). Each set
 * applies from its date until a later one replaces it, so past days are
 * judged against the targets that applied then.
 */
export interface DailyTargets {
  effectiveFrom: string;
  energyKj: number | null;
  proteinG: number | null;
  carbohydrateG: number | null;
  fatTotalG: number | null;
  fibreG: number | null;
  sodiumMg: number | null;
  budgetCents: number | null;
}

/** The targets in force on a date (ISO yyyy-mm-dd), or null if none had started yet. */
export function targetsOn(date: string, history: DailyTargets[]): DailyTargets | null {
  let current: DailyTargets | null = null;
  for (const targets of history) {
    // ISO dates compare correctly as strings.
    if (
      targets.effectiveFrom <= date &&
      (!current || targets.effectiveFrom > current.effectiveFrom)
    ) {
      current = targets;
    }
  }
  return current;
}

/** How far through a target a value is, from 0 upwards (1 = reached). Null without a target. */
export function progress(value: number, target: number | null): number | null {
  if (target === null || target <= 0) return null;
  return Math.max(value, 0) / target;
}
