import type { CustomisedMeal } from '../customisation/calculate';
import {
  isChooseOne,
  type MenuModel,
  type MenuOption,
  type Selection,
} from '../customisation/model';
import type { NutrientKey } from '../nutrition/nutrients';
import type { Limits } from './request';

/** One difference from the standard order, in words someone ordering would use. */
export type Change =
  | { kind: 'swapped'; group: string; from: string; to: string }
  | { kind: 'added'; label: string; quantity: number; action: MenuOption['action'] }
  | { kind: 'removed'; label: string; action: MenuOption['action'] }
  | { kind: 'more'; label: string; quantity: number };

export function describeChanges(
  model: MenuModel,
  standard: Selection,
  selection: Selection,
): Change[] {
  const changes: Change[] = [];
  for (const group of model.groups) {
    if (isChooseOne(group)) {
      const before = group.options.find((option) => (standard[option.id] ?? 0) > 0);
      const after = group.options.find((option) => (selection[option.id] ?? 0) > 0);
      if (before && after && before.id !== after.id) {
        changes.push({ kind: 'swapped', group: group.name, from: before.label, to: after.label });
      }
      continue;
    }
    for (const option of group.options) {
      const before = standard[option.id] ?? 0;
      const after = selection[option.id] ?? 0;
      if (after === before) continue;
      if (after === 0)
        changes.push({ kind: 'removed', label: option.label, action: option.action });
      else if (before === 0) {
        changes.push({
          kind: 'added',
          label: option.label,
          quantity: after,
          action: option.action,
        });
      } else changes.push({ kind: 'more', label: option.label, quantity: after });
    }
  }
  return changes;
}

const limitNames: Partial<Record<NutrientKey, [string, string]>> = {
  energyKcal: ['Energy', 'kcal'],
  proteinG: ['Protein', 'g'],
  fatTotalG: ['Fat', 'g'],
  fatSaturatedG: ['Saturated fat', 'g'],
  carbohydrateG: ['Carbohydrate', 'g'],
  sugarsG: ['Sugars', 'g'],
  fibreG: ['Fibre', 'g'],
  sodiumMg: ['Sodium', 'mg'],
};

/**
 * The limits the result is pressed right up against (within 2%). These are
 * the ones to relax for a different answer.
 */
export function bindingLimits(meal: CustomisedMeal, limits: Limits): string[] {
  const close = (value: number, limit: number) =>
    Math.abs(value - limit) <= Math.max(Math.abs(limit) * 0.02, 1e-9);
  const binding: string[] = [];
  if (
    limits.maxPriceCents !== undefined &&
    meal.priceCents !== null &&
    close(meal.priceCents, limits.maxPriceCents)
  ) {
    binding.push('Budget');
  }
  for (const [key, range] of Object.entries(limits.nutrients ?? {})) {
    const value = meal.nutrients[key as NutrientKey];
    const [name, unit] = limitNames[key as NutrientKey] ?? [key, ''];
    if (value === null) continue;
    if (range.max !== undefined && close(value, range.max)) {
      binding.push(`${name} at most ${String(range.max)} ${unit}`.trim());
    }
    if (range.min !== undefined && close(value, range.min)) {
      binding.push(`${name} at least ${String(range.min)} ${unit}`.trim());
    }
  }
  return binding;
}
