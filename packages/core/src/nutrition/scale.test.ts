import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { emptyNutrients, isIncomplete, type Nutrients } from './nutrients';
import { per100Factor, per100ToServing, scaleNutrients, servingToPer100 } from './scale';

const yoghurtPer100: Nutrients = {
  energyKj: 290,
  energyKcal: 69,
  proteinG: 9.4,
  carbohydrateG: 5.3,
  sugarsG: 4.1,
  fatTotalG: 0.2,
  fatSaturatedG: 0.1,
  fibreG: null,
  sodiumMg: 45,
};

describe('per100ToServing', () => {
  it('scales a per-100 g panel to a 170 g tub', () => {
    const serving = per100ToServing(yoghurtPer100, 'per_100g', 170, 'g');
    expect(serving?.proteinG).toBeCloseTo(15.98, 10);
    expect(serving?.energyKj).toBeCloseTo(493, 10);
  });

  it('keeps unpublished nutrients missing instead of zero', () => {
    expect(per100ToServing(yoghurtPer100, 'per_100g', 170, 'g')?.fibreG).toBeNull();
  });

  it('refuses to mix grams with a per-100 ml panel', () => {
    expect(per100ToServing(yoghurtPer100, 'per_100ml', 170, 'g')).toBeNull();
    expect(per100Factor('per_100g', 2, 'each')).toBeNull();
  });
});

describe('servingToPer100', () => {
  it('converts a 455 g bowl back to per 100 g', () => {
    const per100 = servingToPer100({ ...emptyNutrients(), proteinG: 44 }, 455);
    expect(per100?.proteinG).toBeCloseTo(9.67, 2);
  });

  it('returns null without a positive serving weight', () => {
    expect(servingToPer100(yoghurtPer100, 0)).toBeNull();
  });

  it('round-trips with per100ToServing', () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 2000, noNaN: true }), (grams) => {
        const serving = per100ToServing(yoghurtPer100, 'per_100g', grams, 'g');
        const back = serving && servingToPer100(serving, grams);
        expect(back?.proteinG).toBeCloseTo(9.4, 8);
      }),
    );
  });
});

describe('scaleNutrients', () => {
  it('rejects negative or non-finite factors', () => {
    expect(() => scaleNutrients(yoghurtPer100, -1)).toThrow(RangeError);
    expect(() => scaleNutrients(yoghurtPer100, Number.NaN)).toThrow(RangeError);
  });
});

describe('isIncomplete', () => {
  it('flags a panel with any missing core nutrient', () => {
    expect(isIncomplete(yoghurtPer100)).toBe(true);
    expect(isIncomplete({ ...yoghurtPer100, fibreG: 0 })).toBe(false);
  });
});
