import {
  balancedWeights,
  type CompletenessPreset,
  type OptimisationObjective,
  type OptimiseRequest,
} from '@metrimunch/core';

/**
 * The optimiser's settings as they appear in the URL, so a goal can be
 * shared, bookmarked, and is still there after opening a result and coming back.
 */
export interface Goal {
  objective: OptimisationObjective;
  maxKcal: number | null;
  minProtein: number | null;
  /** In dollars, as people type it. */
  budget: number | null;
  targetKcal: number;
  targetProtein: number;
  completeness: CompletenessPreset;
  vendors: string[];
}

interface ObjectiveCopy {
  label: string;
  description: string;
  needs: 'maxKcal' | 'minProtein' | 'target' | null;
  usesPrice: boolean;
}

export const objectiveCopy: Record<OptimisationObjective, ObjectiveCopy> = {
  max_protein_within_kcal: {
    label: 'Most protein',
    description: 'As much protein as possible without going over your energy limit.',
    needs: 'maxKcal',
    usesPrice: false,
  },
  min_kcal_with_protein: {
    label: 'Lightest',
    description: 'The fewest kilocalories that still give you enough protein.',
    needs: 'minProtein',
    usesPrice: false,
  },
  max_protein_per_kcal: {
    label: 'Leanest',
    description: 'The most protein for every 100 kcal.',
    needs: null,
    usesPrice: false,
  },
  max_protein_per_dollar: {
    label: 'Best value',
    description: 'The most protein for every dollar.',
    needs: null,
    usesPrice: true,
  },
  min_cost_with_protein: {
    label: 'Cheapest',
    description: 'The lowest price that still gives you enough protein.',
    needs: 'minProtein',
    usesPrice: true,
  },
  target_range: {
    label: 'Closest to a target',
    description: 'As near as possible to the energy and protein you’re aiming for.',
    needs: 'target',
    usesPrice: false,
  },
  balanced: {
    label: 'Balanced',
    description: `Each gram of protein counts for ${String(-1 / balancedWeights.perKcal)} kcal or $${String(-1 / balancedWeights.perCent / 100)}, then the best overall wins.`,
    needs: null,
    usesPrice: true,
  },
};

export const objectiveOrder = Object.keys(objectiveCopy) as OptimisationObjective[];

export const completenessCopy: Record<CompletenessPreset, { label: string; description: string }> =
  {
    practical: {
      label: 'Recognisable',
      description: 'Leave out up to 2 things and add up to 3 extras.',
    },
    strict: {
      label: 'Close to standard',
      description: 'Leave nothing out and add 1 extra at most.',
    },
    off: { label: 'Anything allowed', description: 'Any change the restaurant accepts.' },
  };

const defaults: Goal = {
  objective: 'max_protein_within_kcal',
  maxKcal: 700,
  minProtein: 40,
  budget: null,
  targetKcal: 650,
  targetProtein: 50,
  completeness: 'practical',
  vendors: [],
};

function positive(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

export function goalFromParams(params: URLSearchParams): Goal {
  const objective = params.get('goal');
  const completeness = params.get('keep');
  return {
    objective: objectiveOrder.includes(objective as OptimisationObjective)
      ? (objective as OptimisationObjective)
      : defaults.objective,
    maxKcal: params.has('kcal') ? positive(params.get('kcal')) : defaults.maxKcal,
    minProtein: params.has('protein') ? positive(params.get('protein')) : defaults.minProtein,
    budget: positive(params.get('budget')),
    targetKcal: positive(params.get('tkcal')) ?? defaults.targetKcal,
    targetProtein: positive(params.get('tprotein')) ?? defaults.targetProtein,
    completeness:
      completeness === 'strict' || completeness === 'off' || completeness === 'practical'
        ? completeness
        : defaults.completeness,
    vendors: (params.get('at') ?? '').split(',').filter(Boolean),
  };
}

export function goalToParams(goal: Goal): URLSearchParams {
  const params = new URLSearchParams({ goal: goal.objective, keep: goal.completeness });
  params.set('kcal', goal.maxKcal === null ? '' : String(goal.maxKcal));
  params.set('protein', goal.minProtein === null ? '' : String(goal.minProtein));
  if (goal.budget !== null) params.set('budget', String(goal.budget));
  if (goal.objective === 'target_range') {
    params.set('tkcal', String(goal.targetKcal));
    params.set('tprotein', String(goal.targetProtein));
  }
  if (goal.vendors.length > 0) params.set('at', goal.vendors.join(','));
  return params;
}

/** What's missing before this goal can run, in words; null when it's ready. */
export function goalProblem(goal: Goal): string | null {
  const needs = objectiveCopy[goal.objective].needs;
  if (needs === 'maxKcal' && goal.maxKcal === null) return 'Set an energy limit.';
  if (needs === 'minProtein' && goal.minProtein === null) return 'Set a minimum amount of protein.';
  return null;
}

export function toRequest(goal: Goal): OptimiseRequest {
  const nutrients: NonNullable<OptimiseRequest['limits']['nutrients']> = {};
  if (goal.maxKcal !== null) nutrients.energyKcal = { max: goal.maxKcal };
  if (goal.minProtein !== null) nutrients.proteinG = { min: goal.minProtein };
  return {
    objective: goal.objective,
    completeness: goal.completeness,
    limits: {
      nutrients,
      ...(goal.budget === null ? {} : { maxPriceCents: Math.round(goal.budget * 100) }),
    },
    ...(goal.objective === 'target_range'
      ? { target: { energyKcal: goal.targetKcal, proteinG: goal.targetProtein } }
      : {}),
  };
}

export function needsPrice(goal: Goal): boolean {
  return objectiveCopy[goal.objective].usesPrice || goal.budget !== null;
}

/**
 * An empty list means every restaurant. Turning one off from "all" keeps the
 * rest; turning the last one off goes back to all rather than to nothing.
 */
export function toggleVendor(selected: string[], slug: string, all: { slug: string }[]): string[] {
  const current = selected.length === 0 ? all.map((vendor) => vendor.slug) : selected;
  const next = current.includes(slug)
    ? current.filter((existing) => existing !== slug)
    : [...current, slug];
  return next.length === 0 || next.length === all.length ? [] : next;
}
