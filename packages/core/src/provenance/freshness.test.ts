import { describe, expect, it } from 'vitest';
import { daysBetween, describeAge, freshnessOf } from './freshness';

const now = new Date('2026-11-30T09:00:00+11:00');
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

describe('freshnessOf', () => {
  it('treats a price checked this month as fresh', () => {
    expect(freshnessOf(daysAgo(20), 'price', now)).toBe('fresh');
  });

  it('marks a price ageing after 45 days and stale after 90', () => {
    expect(freshnessOf(daysAgo(45), 'price', now)).toBe('ageing');
    expect(freshnessOf(daysAgo(90), 'price', now)).toBe('stale');
  });

  it('gives nutrition a longer window', () => {
    expect(freshnessOf(daysAgo(90), 'nutrition', now)).toBe('fresh');
    expect(freshnessOf(daysAgo(400), 'nutrition', now)).toBe('stale');
  });
});

describe('describeAge', () => {
  it('reads naturally', () => {
    expect(describeAge(daysAgo(0), now)).toBe('today');
    expect(describeAge(daysAgo(1), now)).toBe('yesterday');
    expect(describeAge(daysAgo(12), now)).toBe('12 days ago');
    expect(describeAge(daysAgo(95), now)).toBe('3 months ago');
    expect(describeAge(daysAgo(800), now)).toBe('2 years ago');
  });

  it('never reports a negative age for a timestamp slightly in the future', () => {
    expect(daysBetween(new Date(now.getTime() + 60_000), now)).toBe(0);
  });
});
