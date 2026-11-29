import { describe, expect, it } from 'vitest';
import { kcalPerStandardDrink, pricePerStandardDrinkCents } from './alcohol';

describe('per standard drink', () => {
  it('divides price by standard drinks', () => {
    expect(pricePerStandardDrinkCents(500, 1.4)).toBeCloseTo(357.14, 2);
  });

  it('divides energy by standard drinks', () => {
    expect(kcalPerStandardDrink(158, 1.4)).toBeCloseTo(112.86, 2);
  });

  it('returns null for alcohol-free drinks or missing inputs', () => {
    expect(pricePerStandardDrinkCents(450, 0)).toBeNull();
    expect(pricePerStandardDrinkCents(null, 1.2)).toBeNull();
    expect(kcalPerStandardDrink(100, null)).toBeNull();
  });
});
