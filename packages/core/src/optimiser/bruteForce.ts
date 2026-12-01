import { calculateMeal } from '../customisation/calculate';
import { isChooseOne, type MenuModel, type Selection } from '../customisation/model';
import { defaultSelection, validateSelection } from '../customisation/selection';
import type { NutrientKey } from '../nutrition/nutrients';
import { at, PRICE, slot, toTotals } from './metrics';
import { objectiveSpec } from './objectives';
import { completenessPresets, type OptimiseRequest } from './request';
import { changeCount, isBetter, selectionKey, type Candidate } from './search';

/**
 * The test oracle: tries every possible order, scores it with the ordinary
 * calculator, and keeps the best by the same ranking. Slow, obviously right.
 */
export function bruteForce(model: MenuModel, request: OptimiseRequest): Candidate | null {
  const objective = objectiveSpec(request);
  const rules = completenessPresets[request.completeness];
  const standard = defaultSelection(model);
  const include = request.include ?? [];
  const exclude = request.exclude ?? [];
  const needsPrice = objective.usesPrice || request.limits.maxPriceCents !== undefined;

  let selections: Selection[] = [{}];
  for (const group of model.groups) {
    for (const option of group.options) {
      const max = isChooseOne(group) ? 1 : option.maxQuantity;
      selections = selections.flatMap((partial) =>
        Array.from({ length: max + 1 }, (_, q) =>
          q === 0 ? partial : { ...partial, [option.id]: q },
        ),
      );
    }
  }

  let best: Candidate | null = null;
  for (const selection of selections) {
    if (validateSelection(model, selection).length > 0) continue;
    if (include.some((id) => (selection[id] ?? 0) === 0)) continue;
    if (exclude.some((id) => (selection[id] ?? 0) > 0)) continue;

    const meal = calculateMeal(model, selection);
    if (!meal.nutritionComplete) continue;
    const totals = toTotals(meal.nutrients, meal.priceCents);
    if (needsPrice && Number.isNaN(at(totals, PRICE))) continue;

    let removals = 0;
    let extraUnits = 0;
    for (const group of model.groups.filter((g) => !isChooseOne(g))) {
      for (const option of group.options) {
        const inBuild =
          option.isDefault || (meal.anchor?.optionIds.includes(option.id) ?? false) ? 1 : 0;
        const quantity = selection[option.id] ?? 0;
        removals += Math.max(inBuild - quantity, 0);
        extraUnits += Math.max(quantity - inBuild, 0);
      }
    }
    if (removals > rules.maxRemovals || extraUnits > rules.maxExtraUnits) continue;

    const { maxPriceCents, nutrients = {} } = request.limits;
    if (maxPriceCents !== undefined && at(totals, PRICE) > maxPriceCents + 1e-9) continue;
    const outside = Object.entries(nutrients).some(([key, range]) => {
      const value = at(totals, slot(key as NutrientKey));
      return (
        Number.isNaN(value) ||
        (range.max !== undefined && value > range.max + 1e-9) ||
        (range.min !== undefined && value < range.min - 1e-9)
      );
    });
    if (outside) continue;

    const candidate: Candidate = {
      selection,
      score: objective.score(totals),
      changeCount: changeCount(standard, selection),
      priceCents: at(totals, PRICE),
      key: selectionKey(selection),
    };
    if (Number.isNaN(candidate.score)) continue;
    if (!best || isBetter(candidate, best)) best = candidate;
  }
  return best;
}
