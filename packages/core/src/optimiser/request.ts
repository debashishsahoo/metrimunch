import type { NutrientKey } from '../nutrition/nutrients';

/** What the optimiser is trying to do. Matches the database's optimisation_objective enum. */
export type OptimisationObjective =
  | 'max_protein_per_dollar'
  | 'max_protein_per_kcal'
  | 'max_protein_within_kcal'
  | 'min_kcal_with_protein'
  | 'min_cost_with_protein'
  | 'target_range'
  | 'balanced';

export interface Range {
  min?: number;
  max?: number;
}

export interface Limits {
  maxPriceCents?: number;
  nutrients?: Partial<Record<NutrientKey, Range>>;
}

/**
 * How far an order may stray from the standard build. Without this, "most
 * protein under 600 kcal" happily becomes a bowl of extra chicken and nothing else.
 */
export type CompletenessPreset = 'practical' | 'strict' | 'off';

export interface CompletenessRules {
  /** Standard ingredients that may be left out. */
  maxRemovals: number;
  /** Extra units that may be added, across all extras. */
  maxExtraUnits: number;
}

export const completenessPresets: Record<CompletenessPreset, CompletenessRules> = {
  practical: { maxRemovals: 2, maxExtraUnits: 3 },
  strict: { maxRemovals: 0, maxExtraUnits: 1 },
  off: { maxRemovals: Number.POSITIVE_INFINITY, maxExtraUnits: Number.POSITIVE_INFINITY },
};

export interface OptimiseRequest {
  objective: OptimisationObjective;
  limits: Limits;
  /** Only for target_range: the kcal and protein to aim for. */
  target?: { energyKcal: number; proteinG: number };
  completeness: CompletenessPreset;
  /** Options that must be in the order. */
  include?: string[];
  /** Options that must not be in the order. */
  exclude?: string[];
}

/** Why a request can't be run as given, or null when it can. */
export function requestProblem(request: OptimiseRequest): string | null {
  const nutrients = request.limits.nutrients ?? {};
  switch (request.objective) {
    case 'max_protein_within_kcal':
      return nutrients.energyKcal?.max === undefined ? 'Set a kilocalorie limit.' : null;
    case 'min_kcal_with_protein':
    case 'min_cost_with_protein':
      return nutrients.proteinG?.min === undefined ? 'Set a minimum amount of protein.' : null;
    case 'target_range':
      return !request.target || request.target.energyKcal <= 0 || request.target.proteinG <= 0
        ? 'Set a kilocalorie and protein target.'
        : null;
    default:
      return null;
  }
}
