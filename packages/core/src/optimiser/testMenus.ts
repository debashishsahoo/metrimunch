import fc from 'fast-check';
import type { MenuModel, MenuOption } from '../customisation/model';
import { emptyNutrients, type Nutrients } from '../nutrition/nutrients';

/** Test menus for the optimiser. Not exported from the package. */

export const n = (
  energyKcal: number,
  proteinG: number,
  extra: Partial<Nutrients> = {},
): Nutrients => ({
  ...emptyNutrients(),
  energyKj: Math.round(energyKcal * 4.184),
  energyKcal,
  proteinG,
  fatTotalG: 0,
  carbohydrateG: 0,
  ...extra,
});

export function option(id: string, overrides: Partial<MenuOption> = {}): MenuOption {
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

/**
 * A burrito bowl shaped like GYG's: two fillings with published builds, a
 * heat choice, rice that can be left out, and a few extras. Nutrition is
 * rounded from GYG's guide; prices are made up.
 */
export function bowl(): MenuModel {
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
          option('chicken', { label: 'Grilled Chicken', isDefault: true }),
          option('beef', { label: 'Ground Beef', priceCents: 100 }),
        ],
      },
      {
        id: 'heat',
        name: 'Heat',
        minSelect: 1,
        maxSelect: 1,
        options: [
          option('mild', { label: 'Mild', isDefault: true }),
          option('spicy', {
            label: 'Spicy',
            delta: n(17, 0.3),
            deltaStatus: 'official',
            priceCents: 0,
          }),
        ],
      },
      {
        id: 'base',
        name: 'Base',
        minSelect: 0,
        maxSelect: null,
        options: [
          option('rice', {
            label: 'White Rice',
            action: 'remove',
            isDefault: true,
            delta: n(217, 4.5),
            deltaStatus: 'estimated',
            priceCents: 0,
          }),
          option('beans', {
            label: 'Black Beans',
            action: 'remove',
            isDefault: true,
            delta: n(90, 5.5),
            deltaStatus: 'estimated',
            priceCents: 0,
          }),
        ],
      },
      {
        id: 'extras',
        name: 'Extras',
        minSelect: 0,
        maxSelect: null,
        options: [
          option('extra-chicken', {
            label: 'Extra Grilled Chicken',
            action: 'add',
            maxQuantity: 2,
            delta: n(144, 27.2),
            deltaStatus: 'official',
            priceCents: 450,
          }),
          option('guacamole', {
            label: 'Guacamole',
            action: 'add',
            delta: n(126, 1.2),
            deltaStatus: 'official',
            priceCents: 300,
          }),
          option('corn-chips', {
            label: 'Corn Chips',
            action: 'add',
            delta: n(76, 1.1),
            deltaStatus: 'official',
            priceCents: 200,
          }),
          option('mystery-sauce', { label: 'Mystery Sauce', action: 'add', priceCents: 50 }),
        ],
      },
    ],
    anchors: [
      {
        id: 'a-chicken',
        label: 'Bowl, mild, grilled chicken',
        optionIds: ['chicken', 'mild'],
        nutrients: n(659, 43.8),
        status: 'official',
        isStandard: true,
      },
      {
        id: 'a-beef',
        label: 'Bowl, mild, ground beef',
        optionIds: ['beef', 'mild'],
        nutrients: n(714, 32.2),
        status: 'official',
        isStandard: false,
      },
    ],
  };
}

/** Small random menus for checking the search against brute force. */
export const arbitraryMenu: fc.Arbitrary<MenuModel> = fc
  .record({
    fillings: fc.array(
      fc.record({
        kcal: fc.integer({ min: 300, max: 900 }),
        protein: fc.integer({ min: 5, max: 60 }),
        price: fc.integer({ min: 0, max: 300 }),
      }),
      { minLength: 1, maxLength: 3 },
    ),
    extras: fc.array(
      fc.record({
        kcal: fc.integer({ min: -250, max: 300 }),
        protein: fc.integer({ min: -10, max: 30 }),
        price: fc.option(fc.integer({ min: 0, max: 600 }), { freq: 6 }),
        // Mostly published, sometimes not.
        published: fc.integer({ min: 0, max: 5 }).map((roll) => roll > 0),
        isDefault: fc.boolean(),
        maxQuantity: fc.integer({ min: 1, max: 2 }),
      }),
      { minLength: 0, maxLength: 5 },
    ),
    excludes: fc.boolean(),
    // Sometimes a published build includes an extra that isn't a default.
    buildListsExtra: fc.boolean(),
  })
  .map(({ fillings, extras, excludes, buildListsExtra }): MenuModel => {
    const fillingOptions = fillings.map((filling, i) =>
      option(`f${String(i)}`, { isDefault: i === 0, priceCents: i === 0 ? null : filling.price }),
    );
    const extraOptions = extras.map((extra, i) =>
      option(`x${String(i)}`, {
        action: extra.isDefault ? 'remove' : 'add',
        isDefault: extra.isDefault,
        maxQuantity: extra.isDefault ? 1 : extra.maxQuantity,
        delta: extra.published ? n(extra.kcal, extra.protein) : null,
        deltaStatus: extra.published ? 'official' : null,
        priceCents: extra.price,
      }),
    );
    return {
      basePriceCents: 1500,
      rules:
        excludes && extraOptions.length >= 2
          ? [{ optionId: 'x0', otherOptionId: 'x1', type: 'excludes' }]
          : [],
      groups: [
        { id: 'filling', name: 'Filling', minSelect: 1, maxSelect: 1, options: fillingOptions },
        { id: 'extras', name: 'Extras', minSelect: 0, maxSelect: null, options: extraOptions },
      ],
      anchors: fillings.map((filling, i) => ({
        id: `a${String(i)}`,
        label: `Build ${String(i)}`,
        optionIds:
          buildListsExtra && i === 0 && extraOptions[0] && !extraOptions[0].isDefault
            ? [`f${String(i)}`, 'x0']
            : [`f${String(i)}`],
        nutrients: n(filling.kcal, filling.protein),
        status: 'official',
        isStandard: i === 0,
      })),
    };
  });
