/**
 * How recently a value was checked. Prices are refreshed monthly by default,
 * so a value becomes "ageing" after about six weeks and "stale" after three
 * months. Nutrition changes far less often and gets longer windows.
 */

export type Freshness = 'fresh' | 'ageing' | 'stale';
export type ValueKind = 'price' | 'nutrition';

const THRESHOLD_DAYS: Record<ValueKind, { ageing: number; stale: number }> = {
  price: { ageing: 45, stale: 90 },
  nutrition: { ageing: 180, stale: 365 },
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Whole days between two instants, never negative. */
export function daysBetween(earlier: Date, later: Date): number {
  return Math.max(0, Math.floor((later.getTime() - earlier.getTime()) / MS_PER_DAY));
}

export function freshnessOf(checkedAt: Date, kind: ValueKind, now: Date = new Date()): Freshness {
  const days = daysBetween(checkedAt, now);
  const limits = THRESHOLD_DAYS[kind];
  if (days >= limits.stale) return 'stale';
  if (days >= limits.ageing) return 'ageing';
  return 'fresh';
}

/** Plain-language age, e.g. "today", "yesterday", "12 days ago", "3 months ago". */
export function describeAge(checkedAt: Date, now: Date = new Date()): string {
  const days = daysBetween(checkedAt, now);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 60) return `${String(days)} days ago`;
  const months = Math.floor(days / 30);
  if (months < 24) return `${String(months)} months ago`;
  return `${String(Math.floor(days / 365))} years ago`;
}
