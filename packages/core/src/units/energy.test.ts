import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { energiesAgree, kcalToKj, kjToKcal, KJ_PER_KCAL } from './energy';

describe('energy conversion', () => {
  it('uses the exact 4.184 kJ per kcal factor', () => {
    expect(KJ_PER_KCAL).toBe(4.184);
    expect(kcalToKj(100)).toBeCloseTo(418.4, 10);
    expect(kjToKcal(418.4)).toBeCloseTo(100, 10);
  });

  it('round-trips any non-negative value', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 20_000, noNaN: true }), (kcal) => {
        expect(kjToKcal(kcalToKj(kcal))).toBeCloseTo(kcal, 8);
      }),
    );
  });
});

describe('energiesAgree', () => {
  it('accepts a published pair rounded to the nearest 10 kJ', () => {
    // GYG Jan 2026 guide: Mild Grilled Chicken Burrito, 3240 kJ / 773 Cal.
    expect(energiesAgree(3240, 773)).toBe(true);
  });

  it('rejects a pair that is clearly inconsistent', () => {
    // Zambrero's Apr 2026 guide misprints one per-100 g energy as "1976kcal" where
    // ~197.6 kcal (≈ 827 kJ) is meant. Validation must reject the pair, not trust it.
    expect(energiesAgree(827, 1976)).toBe(false);
  });

  it('treats zero energy as agreeing', () => {
    expect(energiesAgree(0, 0)).toBe(true);
  });
});
