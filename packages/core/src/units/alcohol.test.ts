import { describe, expect, it } from 'vitest';
import { alcoholEnergyKj, gramsOfAlcohol, standardDrinks } from './alcohol';

describe('standard drinks', () => {
  it('calculates a 375 ml can at 4.8% ABV', () => {
    // 375 × 0.048 × 0.789 = 14.2 g → 1.4 standard drinks
    expect(gramsOfAlcohol(375, 4.8)).toBeCloseTo(14.202, 3);
    expect(standardDrinks(375, 4.8)).toBeCloseTo(1.42, 2);
  });

  it('returns zero for alcohol-free drinks', () => {
    expect(standardDrinks(330, 0)).toBe(0);
  });

  it('estimates energy from alcohol only', () => {
    expect(alcoholEnergyKj(375, 4.8)).toBeCloseTo(411.9, 1);
  });
});
