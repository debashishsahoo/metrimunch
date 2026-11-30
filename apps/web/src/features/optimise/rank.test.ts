import { optimise, type OptimiseRequest } from '@metrimunch/core';
import { describe, expect, it } from 'vitest';
import { buildMenuModel } from '@/catalog/menu';
import { bowlDetail } from '@/features/menu-item/testFixtures';
import type { OptimisableItem } from './api';
import { rankResults } from './rank';

function item(variantId: string, vendorSlug: string, scale: number): OptimisableItem {
  const detail = bowlDetail();
  // Scale the published builds so items score differently.
  const anchors = detail.anchors.map((anchor) => ({
    ...anchor,
    nutrients: { ...anchor.nutrients, proteinG: (anchor.nutrients.proteinG ?? 0) * scale },
  }));
  return {
    variantId,
    name: `Bowl ${variantId}`,
    sizeLabel: 'Regular',
    isDefaultSize: true,
    vendorName: vendorSlug,
    vendorSlug,
    href: `/menu/${vendorSlug}/bowl?size=regular`,
    isSample: true,
    menu: { ...detail, anchors },
  };
}

const request: OptimiseRequest = {
  objective: 'max_protein_within_kcal',
  limits: { nutrients: { energyKcal: { max: 800 } } },
  completeness: 'practical',
};

function replyFor(items: OptimisableItem[], req: OptimiseRequest) {
  return {
    id: 1,
    elapsedMs: 1,
    results: items.map((entry) => ({
      variantId: entry.variantId,
      result: optimise(buildMenuModel(entry.menu, 'city'), req),
    })),
  };
}

describe('rankResults', () => {
  const items = [item('a', 'north', 1), item('b', 'north', 1.5), item('c', 'south', 1.2)];

  it('orders every answer by score and picks the best per restaurant', () => {
    const ranking = rankResults(items, replyFor(items, request));
    expect(ranking.ranked.map((result) => result.item.variantId)).toEqual(['b', 'c', 'a']);
    expect(ranking.bestPerVendor.map((result) => result.item.variantId)).toEqual(['b', 'c']);
  });

  it('counts items where nothing fits', () => {
    const impossible: OptimiseRequest = {
      ...request,
      limits: { nutrients: { energyKcal: { max: 100 } } },
    };
    const ranking = rankResults(items, replyFor(items, impossible));
    expect(ranking.ranked).toEqual([]);
    expect(ranking.noFit).toBe(3);
  });
});
