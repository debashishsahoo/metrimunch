import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { calculateMeal } from '../customisation/calculate';
import type { MenuModel } from '../customisation/model';
import { bruteForce } from './bruteForce';
import type { OptimisationObjective, OptimiseRequest } from './request';
import { optimise, selectionKey } from './search';
import { arbitraryMenu, bowl } from './testMenus';

const request = (overrides: Partial<OptimiseRequest>): OptimiseRequest => ({
  objective: 'max_protein_per_kcal',
  limits: {},
  completeness: 'practical',
  ...overrides,
});

describe('optimise: hand-checked cases', () => {
  it('finds the most protein within 900 kcal', () => {
    // Standard 659 kcal / 43.8 g. Two extra chicken (+288 / +54.4) would
    // reach 947 kcal, so rice comes out (−217 / −4.5), and spicy (+17 / +0.3)
    // and guacamole (+126 / +1.2, the third extra unit allowed) still fit:
    // 873 kcal and 95.2 g.
    const result = optimise(
      bowl(),
      request({
        objective: 'max_protein_within_kcal',
        limits: { nutrients: { energyKcal: { max: 900 } } },
      }),
    );
    expect(result.status).toBe('found');
    expect(result.best?.selection).toEqual({
      chicken: 1,
      spicy: 1,
      beans: 1,
      'extra-chicken': 2,
      guacamole: 1,
    });
    expect(result.best?.meal.nutrients.energyKcal).toBeCloseTo(873);
    expect(result.best?.meal.nutrients.proteinG).toBeCloseTo(95.2);
  });

  it('keeps the order recognisable under the strict preset', () => {
    const result = optimise(
      bowl(),
      request({
        objective: 'max_protein_within_kcal',
        completeness: 'strict',
        limits: { nutrients: { energyKcal: { max: 900 } } },
      }),
    );
    // Strict: nothing left out, at most one extra unit.
    expect(result.best?.selection).toEqual({
      chicken: 1,
      spicy: 1,
      rice: 1,
      beans: 1,
      'extra-chicken': 1,
    });
  });

  it('finds the cheapest order with at least 70 g of protein', () => {
    const result = optimise(
      bowl(),
      request({
        objective: 'min_cost_with_protein',
        limits: { nutrients: { proteinG: { min: 70 } } },
      }),
    );
    // One extra chicken gives 71 g for $21.40; nothing cheaper reaches 70 g.
    expect(result.best?.meal.priceCents).toBe(2140);
    expect(result.best?.changes).toEqual([
      { kind: 'added', label: 'Extra Grilled Chicken', quantity: 1, action: 'add' },
    ]);
    // 71 g sits within 2% of the 70 g minimum, so that's the limit to relax.
    expect(result.best?.binding).toEqual(['Protein at least 70 g']);
  });

  it('never changes an option whose nutrition is unpublished', () => {
    const result = optimise(bowl(), request({ objective: 'max_protein_per_dollar' }));
    expect(result.best?.selection['mystery-sauce']).toBeUndefined();
    expect(result.leftAlone).toContainEqual({
      optionId: 'mystery-sauce',
      label: 'Mystery Sauce',
      reason: 'nutrition_unpublished',
    });
  });

  it('respects include and exclude lists', () => {
    const result = optimise(
      bowl(),
      request({
        objective: 'max_protein_within_kcal',
        limits: { nutrients: { energyKcal: { max: 1200 } } },
        include: ['guacamole', 'beef'],
        exclude: ['extra-chicken'],
      }),
    );
    expect(result.best?.selection.guacamole).toBe(1);
    expect(result.best?.selection.beef).toBe(1);
    expect(result.best?.selection['extra-chicken']).toBeUndefined();
  });

  it('reports when nothing fits, and when the request is missing a limit', () => {
    expect(
      optimise(
        bowl(),
        request({
          objective: 'min_kcal_with_protein',
          limits: { nutrients: { proteinG: { min: 500 } } },
        }),
      ).status,
    ).toBe('infeasible');
    const missing = optimise(bowl(), request({ objective: 'min_kcal_with_protein' }));
    expect(missing.status).toBe('invalid_request');
    expect(missing.message).toBe('Set a minimum amount of protein.');
  });

  it('prefers the standard order when changes would not improve the score', () => {
    const result = optimise(
      bowl(),
      request({
        objective: 'target_range',
        target: { energyKcal: 659, proteinG: 43.8 },
      }),
    );
    expect(result.best?.changes).toEqual([]);
  });

  it('agrees with the calculator about its own result', () => {
    const model = bowl();
    const result = optimise(model, request({ objective: 'balanced' }));
    const meal = calculateMeal(model, result.best?.selection ?? {});
    expect(result.best?.meal).toEqual(meal);
  });
});

const objectives: OptimisationObjective[] = [
  'max_protein_per_dollar',
  'max_protein_per_kcal',
  'max_protein_within_kcal',
  'min_kcal_with_protein',
  'min_cost_with_protein',
  'target_range',
  'balanced',
];

const arbitraryRequest: fc.Arbitrary<OptimiseRequest> = fc
  .record({
    objective: fc.constantFrom(...objectives),
    completeness: fc.constantFrom('practical' as const, 'strict' as const, 'off' as const),
    limits: fc.record({
      maxPriceCents: fc.option(fc.integer({ min: 1400, max: 3000 }), { nil: undefined }),
      nutrients: fc.record({
        energyKcal: fc.record({ max: fc.integer({ min: 300, max: 1500 }) }),
        proteinG: fc.record({ min: fc.integer({ min: 0, max: 80 }) }),
      }),
    }),
    target: fc.record({
      energyKcal: fc.integer({ min: 300, max: 1200 }),
      proteinG: fc.integer({ min: 10, max: 90 }),
    }),
  })
  .map((built) => {
    // fast-check can't express "absent", so drop the undefined budget explicitly.
    const { maxPriceCents, ...rest } = built.limits;
    return {
      ...built,
      limits: maxPriceCents === undefined ? rest : { ...rest, maxPriceCents },
    };
  });

describe('optimise: matches brute force', () => {
  it('returns the same best order as trying everything', () => {
    fc.assert(
      fc.property(arbitraryMenu, arbitraryRequest, (model: MenuModel, req: OptimiseRequest) => {
        const expected = bruteForce(model, req);
        const result = optimise(model, req);
        if (expected === null) {
          expect(result.best).toBeNull();
          return;
        }
        expect(result.best).not.toBeNull();
        expect(result.best?.score).toBeCloseTo(expected.score, 9);
        expect(selectionKey(result.best?.selection ?? {})).toBe(expected.key);
      }),
      { numRuns: 400 },
    );
  });

  it('matches brute force on the GYG-shaped bowl for every objective', () => {
    for (const objective of objectives) {
      for (const completeness of ['practical', 'strict', 'off'] as const) {
        const req = request({
          objective,
          completeness,
          limits: { nutrients: { energyKcal: { max: 1000 }, proteinG: { min: 40 } } },
          target: { energyKcal: 800, proteinG: 70 },
        });
        const expected = bruteForce(bowl(), req);
        expect(selectionKey(optimise(bowl(), req).best?.selection ?? {})).toBe(expected?.key);
      }
    }
  });
});
