import { describe, expect, it } from 'vitest';
import type { MenuModel } from '../customisation/model';
import type { OptimisationObjective, OptimiseRequest } from './request';
import { optimise } from './search';
import { n, option } from './testMenus';

/**
 * A menu as large as GYG's biggest: 7 fillings × 2 heats, 3 removable base
 * ingredients and 14 extras that can be doubled. Values are spread out so
 * the search can't shortcut on identical options.
 */
function largeMenu(): MenuModel {
  const fillings = Array.from({ length: 7 }, (_, i) =>
    option(`filling-${String(i)}`, { isDefault: i === 0, priceCents: i * 50 }),
  );
  return {
    basePriceCents: 1690,
    rules: [],
    groups: [
      { id: 'filling', name: 'Filling', minSelect: 1, maxSelect: 1, options: fillings },
      {
        id: 'heat',
        name: 'Heat',
        minSelect: 1,
        maxSelect: 1,
        options: [
          option('mild', { isDefault: true }),
          option('spicy', { delta: n(17, 0.3), deltaStatus: 'official', priceCents: 0 }),
        ],
      },
      {
        id: 'base',
        name: 'Base',
        minSelect: 0,
        maxSelect: null,
        options: ['rice', 'beans', 'cheese'].map((id, i) =>
          option(id, {
            action: 'remove',
            isDefault: true,
            delta: n(90 + i * 60, 2 + i * 1.5),
            deltaStatus: 'estimated',
            priceCents: 0,
          }),
        ),
      },
      {
        id: 'extras',
        name: 'Extras',
        minSelect: 0,
        maxSelect: null,
        options: Array.from({ length: 14 }, (_, i) =>
          option(`extra-${String(i)}`, {
            action: 'add',
            maxQuantity: 2,
            delta: n(40 + ((i * 37) % 260), 1 + ((i * 13) % 29)),
            deltaStatus: 'official',
            priceCents: 150 + ((i * 70) % 400),
          }),
        ),
      },
    ],
    anchors: fillings.map((filling, i) => ({
      id: `anchor-${String(i)}`,
      label: filling.id,
      optionIds: [filling.id, 'mild'],
      nutrients: n(600 + ((i * 41) % 150), 30 + ((i * 7) % 20)),
      status: 'official',
      isStandard: i === 0,
    })),
  };
}

const objectives: OptimisationObjective[] = [
  'max_protein_per_dollar',
  'max_protein_per_kcal',
  'max_protein_within_kcal',
  'min_kcal_with_protein',
  'min_cost_with_protein',
  'target_range',
  'balanced',
];

function timed(model: MenuModel, request: OptimiseRequest) {
  const started = Date.now();
  const result = optimise(model, request);
  return { result, ms: Date.now() - started };
}

describe('optimise: performance', () => {
  const model = largeMenu();
  const limits = { nutrients: { energyKcal: { max: 900 }, proteinG: { min: 45 } } };
  const target = { energyKcal: 750, proteinG: 60 };

  it('answers every objective within 50 ms with the practical preset', () => {
    // Warm up the JIT so the measurement reflects steady state.
    optimise(model, { objective: 'balanced', limits, target, completeness: 'practical' });
    for (const objective of objectives) {
      const { result, ms } = timed(model, { objective, limits, target, completeness: 'practical' });
      expect(result.complete).toBe(true);
      expect(ms).toBeLessThan(50);
    }
  });

  it('finishes exhaustively even with no completeness limits', () => {
    for (const objective of objectives) {
      const { result } = timed(model, { objective, limits, target, completeness: 'off' });
      expect(result.status).toBe('found');
      expect(result.complete).toBe(true);
    }
  });
});
