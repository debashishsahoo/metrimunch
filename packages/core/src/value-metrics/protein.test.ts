import { describe, expect, it } from 'vitest';
import { costPer10gProtein, proteinPerDollar } from './protein';

describe('proteinPerDollar', () => {
  it('divides protein by the price in dollars', () => {
    expect(proteinPerDollar(44, 1690)).toBeCloseTo(2.6036, 4);
  });

  it('returns null when price or protein is unknown', () => {
    expect(proteinPerDollar(null, 1690)).toBeNull();
    expect(proteinPerDollar(44, null)).toBeNull();
  });

  it('returns null for a free or negative price rather than infinity', () => {
    expect(proteinPerDollar(10, 0)).toBeNull();
    expect(proteinPerDollar(10, -100)).toBeNull();
  });
});

describe('costPer10gProtein', () => {
  it('scales the price to 10 g of protein', () => {
    // $2.50 for 16 g of protein → 156.25 cents per 10 g
    expect(costPer10gProtein(16, 250)).toBeCloseTo(156.25, 6);
  });

  it('returns null when there is no protein', () => {
    expect(costPer10gProtein(0, 250)).toBeNull();
  });
});
