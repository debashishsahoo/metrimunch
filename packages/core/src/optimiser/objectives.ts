import { at, KCAL, PRICE, PROTEIN, type Totals } from './metrics';
import type { OptimisationObjective, OptimiseRequest } from './request';

/**
 * Every objective is expressed as a score where higher is better, so the
 * search only needs one comparison. `bound` must never be lower than the
 * score of any order whose totals fall between `low` and `high`; the search
 * skips a branch when even its bound can't beat the best order found so far.
 */
export interface ObjectiveSpec {
  usesPrice: boolean;
  score: (totals: Totals) => number;
  bound: (low: Totals, high: Totals) => number;
}

/** A ratio's best case: the largest top over the smallest bottom (bottoms are positive here). */
function ratioBound(topHigh: number, bottomLow: number, bottomHigh: number): number {
  if (topHigh <= 0) return topHigh / bottomHigh;
  return bottomLow > 0 ? topHigh / bottomLow : Number.POSITIVE_INFINITY;
}

/** How far a value range is from a target: zero if the target is inside it. */
function gap(target: number, low: number, high: number): number {
  if (target < low) return low - target;
  if (target > high) return target - high;
  return 0;
}

/** The "balanced" weights, shown to people as-is: each gram of protein is worth 20 kcal or $2. */
export const balancedWeights = { perGramProtein: 1, perKcal: -1 / 20, perCent: -1 / 200 };

export function objectiveSpec(request: OptimiseRequest): ObjectiveSpec {
  const objective: OptimisationObjective = request.objective;
  switch (objective) {
    case 'max_protein_per_dollar':
      return {
        usesPrice: true,
        score: (t) => at(t, PROTEIN) / (at(t, PRICE) / 100),
        bound: (lo, hi) => ratioBound(at(hi, PROTEIN), at(lo, PRICE) / 100, at(hi, PRICE) / 100),
      };
    case 'max_protein_per_kcal':
      // Per 100 kcal, so the numbers read naturally (e.g. 6.6 g per 100 kcal).
      return {
        usesPrice: false,
        score: (t) => (at(t, PROTEIN) / at(t, KCAL)) * 100,
        bound: (lo, hi) => ratioBound(at(hi, PROTEIN), at(lo, KCAL), at(hi, KCAL)) * 100,
      };
    case 'max_protein_within_kcal':
      return {
        usesPrice: false,
        score: (t) => at(t, PROTEIN),
        bound: (_lo, hi) => at(hi, PROTEIN),
      };
    case 'min_kcal_with_protein':
      return {
        usesPrice: false,
        score: (t) => -at(t, KCAL),
        bound: (lo) => -at(lo, KCAL),
      };
    case 'min_cost_with_protein':
      return {
        usesPrice: true,
        score: (t) => -at(t, PRICE),
        bound: (lo) => -at(lo, PRICE),
      };
    case 'target_range': {
      const target = request.target ?? { energyKcal: 1, proteinG: 1 };
      // Relative distance, so 10% off on energy counts the same as 10% off on protein.
      return {
        usesPrice: false,
        score: (t) =>
          -(
            Math.abs(at(t, KCAL) - target.energyKcal) / target.energyKcal +
            Math.abs(at(t, PROTEIN) - target.proteinG) / target.proteinG
          ),
        bound: (lo, hi) =>
          -(
            gap(target.energyKcal, at(lo, KCAL), at(hi, KCAL)) / target.energyKcal +
            gap(target.proteinG, at(lo, PROTEIN), at(hi, PROTEIN)) / target.proteinG
          ),
      };
    }
    case 'balanced': {
      const w = balancedWeights;
      return {
        usesPrice: true,
        score: (t) =>
          w.perGramProtein * at(t, PROTEIN) + w.perKcal * at(t, KCAL) + w.perCent * at(t, PRICE),
        bound: (lo, hi) =>
          w.perGramProtein * at(hi, PROTEIN) + w.perKcal * at(lo, KCAL) + w.perCent * at(lo, PRICE),
      };
    }
  }
}
