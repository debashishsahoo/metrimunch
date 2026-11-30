import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { emptyNutrients, type Nutrients } from '../nutrition/nutrients';
import { calculateMeal, closestAnchor } from './calculate';
import type { MenuModel, MenuOption } from './model';
import {
  chooseOne,
  defaultSelection,
  sameSelection,
  setQuantity,
  validateSelection,
} from './selection';

// Figures from GYG's guide (current at 29 Oct 2026) for a regular burrito bowl.
// Prices are illustrative test values in cents.
const n = (energyKj: number, energyKcal: number, proteinG: number): Nutrients => ({
  ...emptyNutrients(),
  energyKj,
  energyKcal,
  proteinG,
});

function option(id: string, overrides: Partial<MenuOption> = {}): MenuOption {
  return {
    id,
    label: id,
    action: 'select',
    isDefault: false,
    maxQuantity: 1,
    delta: null,
    deltaStatus: null,
    priceCents: null,
    ...overrides,
  };
}

function bowl(): MenuModel {
  return {
    basePriceCents: 1690,
    rules: [],
    groups: [
      {
        id: 'filling',
        name: 'Filling',
        minSelect: 1,
        maxSelect: 1,
        options: [
          option('chicken', { isDefault: true }),
          option('beef', { priceCents: 100 }),
          option('pork'),
        ],
      },
      {
        id: 'heat',
        name: 'Heat',
        minSelect: 1,
        maxSelect: 1,
        options: [
          option('mild', { isDefault: true }),
          option('spicy', { delta: n(70, 17, 0.3), deltaStatus: 'official', priceCents: 0 }),
        ],
      },
      {
        id: 'extras',
        name: 'Extras',
        minSelect: 0,
        maxSelect: null,
        options: [
          option('extra-chicken', {
            action: 'add',
            maxQuantity: 2,
            delta: n(604, 144, 27.2),
            deltaStatus: 'official',
            priceCents: 450,
          }),
          option('guacamole', {
            action: 'add',
            delta: n(526, 126, 1.2),
            deltaStatus: 'official',
            priceCents: 300,
          }),
          option('mystery-sauce', { action: 'add', priceCents: 50 }),
        ],
      },
    ],
    anchors: [
      {
        id: 'a-chicken',
        label: 'Bowl, mild, grilled chicken',
        optionIds: ['chicken', 'mild'],
        nutrients: n(2760, 659, 43.8),
        status: 'official',
        isStandard: true,
      },
      {
        id: 'a-beef',
        label: 'Bowl, mild, ground beef',
        optionIds: ['beef', 'mild'],
        nutrients: n(2990, 714, 32.2),
        status: 'official',
        isStandard: false,
      },
    ],
  };
}

describe('calculateMeal', () => {
  it('returns the published build exactly for the standard order', () => {
    const model = bowl();
    const meal = calculateMeal(model, defaultSelection(model));
    expect(meal.nutrients).toEqual(n(2760, 659, 43.8));
    expect(meal.priceCents).toBe(1690);
    expect(meal.accuracy).toBe('official');
    expect(meal.nutritionComplete && meal.priceComplete).toBe(true);
    expect(meal.problems).toEqual([]);
  });

  it('starts from the matching published build and adds published changes', () => {
    const model = bowl();
    let selection = chooseOne(model, defaultSelection(model), 'beef');
    selection = chooseOne(model, selection, 'spicy');
    selection = setQuantity(selection, 'extra-chicken', 2);
    selection = setQuantity(selection, 'guacamole', 1);

    const meal = calculateMeal(model, selection);
    expect(meal.anchor?.id).toBe('a-beef');
    // Hand calculation: 2990 + 70 + 2×604 + 526 kJ; 714 + 17 + 2×144 + 126 kcal; 32.2 + 0.3 + 2×27.2 + 1.2 g.
    expect(meal.nutrients.energyKj).toBe(4794);
    expect(meal.nutrients.energyKcal).toBe(1145);
    expect(meal.nutrients.proteinG).toBeCloseTo(88.1, 10);
    // $16.90 + $1.00 beef + 2 × $4.50 + $3.00
    expect(meal.priceCents).toBe(2990);
    expect(meal.accuracy).toBe('official');
  });

  it('never counts a change twice', () => {
    const model = bowl();
    const twice = calculateMeal(model, setQuantity(defaultSelection(model), 'extra-chicken', 2));
    const once = calculateMeal(model, setQuantity(defaultSelection(model), 'extra-chicken', 1));
    expect((twice.nutrients.proteinG ?? 0) - (once.nutrients.proteinG ?? 0)).toBeCloseTo(27.2, 10);
  });

  it('names a change with no published figures and marks the total incomplete', () => {
    const model = bowl();
    const meal = calculateMeal(model, setQuantity(defaultSelection(model), 'mystery-sauce', 1));
    expect(meal.nutritionComplete).toBe(false);
    expect(meal.accuracy).toBe('unavailable');
    expect(meal.terms.find((t) => t.label === 'mystery-sauce')?.nutrients).toBeNull();
    // The price is still known: the sauce has a recorded price.
    expect(meal.priceCents).toBe(1740);
  });

  it('marks the price incomplete when a chosen option has no recorded price', () => {
    const model = bowl();
    const meal = calculateMeal(model, chooseOne(model, defaultSelection(model), 'pork'));
    expect(meal.priceComplete).toBe(false);
    expect(meal.priceCents).toBeNull();
  });

  it('uses the difference between two published builds when no change is published', () => {
    // Pork has no build of its own here, but a spicy-pork and mild-pork pair would let us derive heat.
    const model = bowl();
    model.groups[1]!.options[1]!.delta = null;
    model.anchors.push({
      id: 'a-chicken-spicy',
      label: 'Bowl, spicy, grilled chicken',
      optionIds: ['chicken', 'spicy'],
      nutrients: n(2830, 676, 44.1),
      status: 'official',
      isStandard: false,
    }); // fmt: skip

    // Beef + spicy: closest build is mild beef; heat is derived from the chicken pair, so it's an estimate.
    const beefSpicy = calculateMeal(
      model,
      chooseOne(model, chooseOne(model, defaultSelection(model), 'beef'), 'spicy'),
    );
    const heat = beefSpicy.terms.find((t) => t.label.startsWith('Heat'));
    expect(heat?.status).toBe('estimated');
    expect(heat?.nutrients?.energyKj).toBe(70);
    expect(beefSpicy.accuracy).toBe('estimated');

    // Chicken + spicy matches a published build exactly.
    const chickenSpicy = calculateMeal(model, chooseOne(model, defaultSelection(model), 'spicy'));
    expect(chickenSpicy.anchor?.id).toBe('a-chicken-spicy');
    expect(chickenSpicy.accuracy).toBe('official');
  });

  it('is linear in the quantity of an extra', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 }), fc.boolean(), (chicken, guac) => {
        const model = bowl();
        let selection = setQuantity(defaultSelection(model), 'extra-chicken', chicken);
        selection = setQuantity(selection, 'guacamole', guac ? 1 : 0);
        const meal = calculateMeal(model, selection);
        expect(meal.nutrients.energyKj).toBe(2760 + chicken * 604 + (guac ? 526 : 0));
        expect(meal.priceCents).toBe(1690 + chicken * 450 + (guac ? 300 : 0));
      }),
    );
  });
});

describe('validateSelection', () => {
  it('requires exactly one choice in a choose-one group', () => {
    const model = bowl();
    expect(validateSelection(model, { ...defaultSelection(model), beef: 1 })).toContain(
      'Filling: choose exactly one.',
    );
    expect(validateSelection(model, { mild: 1 })).toContain('Filling: choose exactly one.');
  });

  it('enforces maximum quantities and combination rules', () => {
    const model = bowl();
    model.rules.push({ optionId: 'guacamole', otherOptionId: 'extra-chicken', type: 'excludes' });
    const selection = setQuantity(
      setQuantity(defaultSelection(model), 'extra-chicken', 3),
      'guacamole',
      1,
    );
    expect(validateSelection(model, selection)).toEqual([
      'extra-chicken: at most 2.',
      "guacamole can't be combined with extra-chicken.",
    ]);
  });

  it('rejects options that do not exist on this menu', () => {
    const model = bowl();
    expect(validateSelection(model, { ...defaultSelection(model), 'extra-lobster': 1 })).toEqual([
      'Unknown option extra-lobster.',
    ]);
  });
});

describe('closestAnchor', () => {
  it('prefers the standard build when nothing matches better', () => {
    const model = bowl();
    expect(closestAnchor(model, chooseOne(model, defaultSelection(model), 'pork'))?.id).toBe(
      'a-chicken',
    );
  });
});

describe('default extras', () => {
  it('counts an extra that comes as standard once, not as an addition', () => {
    const model = bowl();
    const extras = model.groups[2];
    extras?.options.push(
      option('cheese', {
        action: 'remove',
        isDefault: true,
        delta: n(400, 100, 6),
        deltaStatus: 'official',
        priceCents: 150,
      }),
    );
    const standard = calculateMeal(model, defaultSelection(model));
    expect(standard.nutrients.energyKcal).toBe(659);
    expect(standard.priceCents).toBe(1690);

    const withoutCheese = calculateMeal(model, setQuantity(defaultSelection(model), 'cheese', 0));
    expect(withoutCheese.nutrients.energyKcal).toBe(559);
    // Leaving something out isn't refunded.
    expect(withoutCheese.priceCents).toBe(1690);
  });
});

describe('sameSelection', () => {
  it('ignores the order things were picked in', () => {
    const model = bowl();
    const roundTrip = chooseOne(
      model,
      chooseOne(model, defaultSelection(model), 'beef'),
      'chicken',
    );
    expect(sameSelection(roundTrip, defaultSelection(model))).toBe(true);
    expect(sameSelection(setQuantity(roundTrip, 'guacamole', 1), defaultSelection(model))).toBe(
      false,
    );
  });
});
