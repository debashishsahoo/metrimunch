import { emptyNutrients, type Nutrients } from '@metrimunch/core';
import type { MenuOptionDetail } from '@/catalog/menu';
import type { MenuItemDetail } from './api';

/**
 * A small burrito bowl for tests: two fillings, one extra and one sauce with no
 * published nutrition. Nutrition follows GYG's guide; prices are made up.
 */

export const n = (energyKj: number, energyKcal: number, proteinG: number): Nutrients => ({
  ...emptyNutrients(),
  energyKj,
  energyKcal,
  proteinG,
});

function option(id: string, overrides: Partial<MenuOptionDetail> = {}): MenuOptionDetail {
  return {
    id,
    label: id,
    action: 'select',
    isDefault: false,
    maxQuantity: 1,
    delta: null,
    deltaStatus: null,
    pricesByPlace: {},
    ...overrides,
  };
}

export function bowlDetail(): MenuItemDetail {
  return {
    variantId: 'bowl-regular',
    isDefaultSize: true,
    name: 'Burrito Bowl',
    description: null,
    vendorName: 'Sample Burrito Bar',
    vendorSlug: 'sample-burrito-bar',
    categoryName: null,
    isSample: true,
    sizes: [{ slug: 'regular', label: 'Regular' }],
    selectedSize: 'regular',
    standardBuildLabel: null,
    components: [],
    groups: [
      {
        id: 'filling',
        name: 'Filling',
        minSelect: 1,
        maxSelect: 1,
        options: [
          option('chicken', { label: 'Grilled Chicken', isDefault: true }),
          option('beef', { label: 'Ground Beef', pricesByPlace: { city: 100, suburb: 150 } }),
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
            delta: n(604, 144, 27.2),
            deltaStatus: 'official',
            pricesByPlace: { city: 450 },
          }),
          option('mystery-sauce', {
            label: 'Mystery Sauce',
            action: 'add',
            pricesByPlace: { city: 50 },
          }),
        ],
      },
    ],
    anchors: [
      {
        id: 'a-chicken',
        label: 'Bowl, grilled chicken',
        optionIds: ['chicken'],
        nutrients: n(2760, 659, 43.8),
        status: 'official',
        isStandard: true,
      },
      {
        id: 'a-beef',
        label: 'Bowl, ground beef',
        optionIds: ['beef'],
        nutrients: n(2990, 714, 32.2),
        status: 'official',
        isStandard: false,
      },
    ],
    rules: [],
    places: [
      { key: 'city', label: 'City store, in store', basePriceCents: 1690 },
      { key: 'suburb', label: 'Suburb store, in store', basePriceCents: 1750 },
    ],
    perServing: n(2760, 659, 43.8),
    per100g: null,
    servingGrams: 455,
    nutritionStatus: 'official',
    nutritionCheckedAt: null,
    prices: [],
    sources: [],
  };
}
