import type { Nutrients } from './nutrients';
import { scaleNutrients } from './scale';
import type { QuantityUnit } from '../units/quantity';

/** How much someone ate: a number of serves, or a weight or volume. */
export type Amount = { serves: number } | { quantity: number; unit: 'g' | 'ml' };

/**
 * Nutrients for an amount, given the values for one serve. Returns null when
 * the amount can't be related to the serve (grams of something whose serve is
 * given in millilitres or as "each").
 */
export function nutrientsForAmount(
  perServing: Nutrients,
  serving: { quantity: number; unit: QuantityUnit } | null,
  amount: Amount,
): Nutrients | null {
  if ('serves' in amount) {
    return amount.serves >= 0 ? scaleNutrients(perServing, amount.serves) : null;
  }
  if (
    serving === null ||
    serving.unit !== amount.unit ||
    !(serving.quantity > 0) ||
    amount.quantity < 0
  ) {
    return null;
  }
  return scaleNutrients(perServing, amount.quantity / serving.quantity);
}
