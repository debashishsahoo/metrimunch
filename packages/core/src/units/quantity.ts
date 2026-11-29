/**
 * Serving and package quantities. Mass and volume are kept separate on
 * purpose: we never assume 1 ml weighs 1 g, because that is wrong for most
 * drinks other than water.
 */

export type MassUnit = 'g' | 'kg' | 'mg';
export type VolumeUnit = 'ml' | 'l';
export type QuantityUnit = MassUnit | VolumeUnit | 'each';

export type Dimension = 'mass' | 'volume' | 'count';

export interface Quantity {
  amount: number;
  unit: QuantityUnit;
}

const TO_BASE: Record<QuantityUnit, { dimension: Dimension; factor: number }> = {
  mg: { dimension: 'mass', factor: 0.001 },
  g: { dimension: 'mass', factor: 1 },
  kg: { dimension: 'mass', factor: 1000 },
  ml: { dimension: 'volume', factor: 1 },
  l: { dimension: 'volume', factor: 1000 },
  each: { dimension: 'count', factor: 1 },
};

export function dimensionOf(unit: QuantityUnit): Dimension {
  return TO_BASE[unit].dimension;
}

/** Converts to grams, millilitres or a count, depending on the unit's dimension. */
export function toBaseAmount(quantity: Quantity): number {
  return quantity.amount * TO_BASE[quantity.unit].factor;
}

/**
 * Converts between units of the same dimension. Returns null rather than
 * guessing when the dimensions differ (e.g. grams to millilitres).
 */
export function convertQuantity(quantity: Quantity, to: QuantityUnit): Quantity | null {
  const from = TO_BASE[quantity.unit];
  const target = TO_BASE[to];
  if (from.dimension !== target.dimension) return null;
  return { amount: (quantity.amount * from.factor) / target.factor, unit: to };
}
