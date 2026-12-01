import { describe, expect, it } from 'vitest';
import { emptyNutrients } from '../nutrition/nutrients';
import { combineNutrients } from '../nutrition/arithmetic';
import { nutrientsForAmount } from '../nutrition/amount';
import { comparabilityNote, onBasis, type Comparable } from './basis';

const yoghurt: Comparable = {
  perServing: { ...emptyNutrients(), energyKj: 493, proteinG: 15.98 },
  servingQuantity: 170,
  servingUnit: 'g',
  pricePerServingCents: 250,
};
const beer: Comparable = {
  perServing: { ...emptyNutrients(), energyKj: 656, proteinG: 1.5 },
  servingQuantity: 375,
  servingUnit: 'ml',
  pricePerServingCents: 500,
};

describe('onBasis', () => {
  it('scales a serve to 100 g', () => {
    expect(onBasis(yoghurt, 'per_100')?.proteinG).toBeCloseTo(9.4, 10);
  });

  it('expresses nutrients per dollar spent', () => {
    // 15.98 g protein for $2.50 → 6.392 g per dollar
    expect(onBasis(yoghurt, 'per_dollar')?.proteinG).toBeCloseTo(6.392, 10);
  });

  it('cannot compute per 100 for items counted as "each", or per dollar without a price', () => {
    expect(onBasis({ ...yoghurt, servingUnit: 'each' }, 'per_100')).toBeNull();
    expect(onBasis({ ...yoghurt, pricePerServingCents: null }, 'per_dollar')).toBeNull();
  });
});

describe('comparabilityNote', () => {
  it('warns when per-100 compares grams with millilitres', () => {
    expect(comparabilityNote([yoghurt, beer], 'per_100')).toMatch(/grams and millilitres/);
    expect(comparabilityNote([yoghurt, beer], 'per_serving')).toBeNull();
    expect(comparabilityNote([yoghurt, yoghurt], 'per_100')).toBeNull();
  });
});

describe('nutrientsForAmount', () => {
  it('scales by serves or by grams', () => {
    expect(
      nutrientsForAmount(yoghurt.perServing, { quantity: 170, unit: 'g' }, { serves: 2 })?.proteinG,
    ).toBeCloseTo(31.96, 10);
    expect(
      nutrientsForAmount(
        yoghurt.perServing,
        { quantity: 170, unit: 'g' },
        { quantity: 85, unit: 'g' },
      )?.proteinG,
    ).toBeCloseTo(7.99, 10);
  });

  it('refuses grams of something served in millilitres', () => {
    expect(
      nutrientsForAmount(
        beer.perServing,
        { quantity: 375, unit: 'ml' },
        { quantity: 100, unit: 'g' },
      ),
    ).toBeNull();
  });
});

describe('combineNutrients', () => {
  it('leaves a nutrient unknown if any part is unknown', () => {
    const total = combineNutrients([
      { nutrients: { ...emptyNutrients(), proteinG: 10, fibreG: 2 }, factor: 1 },
      { nutrients: { ...emptyNutrients(), proteinG: 5, fibreG: null }, factor: 2 },
    ]);
    expect(total.proteinG).toBe(20);
    expect(total.fibreG).toBeNull();
  });
});
