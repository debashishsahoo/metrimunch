import type { Recommendation } from '@metrimunch/core';
import type { OptimisableItem } from './api';
import type { OptimiseReply } from './runJob';

export interface RankedResult {
  item: OptimisableItem;
  recommendation: Recommendation;
}

export interface Ranking {
  /** Every item with a valid answer, best first. */
  ranked: RankedResult[];
  /** The single best answer at each restaurant, best first. */
  bestPerVendor: RankedResult[];
  /** Items that have nutrition but no order meets the limits. */
  noFit: number;
}

/**
 * Orders the answers. Every result was scored on the same objective, so
 * scores compare directly across restaurants; ties go to the item name.
 */
export function rankResults(items: OptimisableItem[], reply: OptimiseReply): Ranking {
  const byId = new Map(items.map((item) => [item.variantId, item]));
  const ranked: RankedResult[] = [];
  let noFit = 0;
  for (const { variantId, result } of reply.results) {
    const item = byId.get(variantId);
    if (!item) continue;
    if (result.best) ranked.push({ item, recommendation: result.best });
    else if (result.status === 'infeasible') noFit++;
  }
  ranked.sort(
    (a, b) =>
      b.recommendation.score - a.recommendation.score ||
      a.item.name.localeCompare(b.item.name) ||
      a.item.sizeLabel.localeCompare(b.item.sizeLabel),
  );

  const seen = new Set<string>();
  const bestPerVendor = ranked.filter((result) => {
    if (seen.has(result.item.vendorSlug)) return false;
    seen.add(result.item.vendorSlug);
    return true;
  });
  return { ranked, bestPerVendor, noFit };
}
