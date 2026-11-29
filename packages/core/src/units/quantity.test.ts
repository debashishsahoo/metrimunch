import { describe, expect, it } from 'vitest';
import { convertQuantity, dimensionOf, toBaseAmount } from './quantity';

describe('quantities', () => {
  it('converts within the same dimension', () => {
    expect(convertQuantity({ amount: 1.5, unit: 'kg' }, 'g')).toEqual({ amount: 1500, unit: 'g' });
    expect(convertQuantity({ amount: 375, unit: 'ml' }, 'l')).toEqual({ amount: 0.375, unit: 'l' });
  });

  it('refuses to convert mass to volume', () => {
    expect(convertQuantity({ amount: 100, unit: 'g' }, 'ml')).toBeNull();
  });

  it('reports base amounts and dimensions', () => {
    expect(toBaseAmount({ amount: 500, unit: 'mg' })).toBe(0.5);
    expect(dimensionOf('each')).toBe('count');
  });
});
