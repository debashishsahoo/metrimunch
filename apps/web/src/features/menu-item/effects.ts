import {
  calculateMeal,
  chooseOne,
  defaultSelection,
  setQuantity,
  type DataStatus,
  type MenuModel,
} from '@metrimunch/core';
import { formatCents, formatNumber } from '@/lib/format';

export interface OptionEffect {
  /** e.g. "+144 kcal, +27.2 g protein"; null when the change isn't published. */
  nutrition: string | null;
  /** e.g. "+$4.50"; null when no price is recorded. */
  price: string | null;
  status: DataStatus;
}

function signed(value: number, digits: number, unit: string): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '±';
  return `${sign}${formatNumber(Math.abs(value), digits)} ${unit}`;
}

/**
 * What picking one option would change, compared with the standard order.
 * Uses the same calculator as the totals, so the hint and the result never disagree.
 */
export function effectOf(
  model: MenuModel,
  optionId: string,
  chooseOneGroup: boolean,
): OptionEffect {
  const standard = defaultSelection(model);
  const changed = chooseOneGroup
    ? chooseOne(model, standard, optionId)
    : setQuantity(standard, optionId, 1);
  const before = calculateMeal(model, standard);
  const after = calculateMeal(model, changed);

  const kcal =
    after.nutritionComplete &&
    after.nutrients.energyKcal !== null &&
    before.nutrients.energyKcal !== null
      ? after.nutrients.energyKcal - before.nutrients.energyKcal
      : null;
  const protein =
    after.nutritionComplete &&
    after.nutrients.proteinG !== null &&
    before.nutrients.proteinG !== null
      ? after.nutrients.proteinG - before.nutrients.proteinG
      : null;
  const price =
    after.priceCents !== null && before.priceCents !== null
      ? after.priceCents - before.priceCents
      : null;

  return {
    nutrition:
      kcal === null || protein === null
        ? null
        : `${signed(kcal, 0, 'kcal')}, ${signed(protein, 1, 'g protein')}`,
    price:
      price === null
        ? null
        : price === 0
          ? 'No charge'
          : `${price > 0 ? '+' : '−'}${formatCents(Math.abs(price))}`,
    status: after.accuracy,
  };
}
