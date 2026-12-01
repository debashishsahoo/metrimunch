import type { CustomisedMeal } from '../customisation/calculate';
import { weakestStatus, type DataStatus } from '../customisation/model';
import { isIncomplete, type Nutrients } from '../nutrition/nutrients';
import { scaleNutrients } from '../nutrition/scale';

/** A status a stored value can have; "unavailable" isn't one, because there's no value. */
export type SnapshotStatus = Exclude<DataStatus, 'unavailable'>;

/**
 * What a diary entry stores about what was eaten, fixed at the time it was
 * logged. A past day shouldn't change because a menu was updated.
 */
export interface Snapshot {
  nutrients: Nutrients;
  priceCents: number | null;
  standardDrinks: number | null;
  status: SnapshotStatus;
  /** False when something that went into it wasn't published (some nutrients, or a whole change). */
  isComplete: boolean;
}

function knownStatus(statuses: DataStatus[]): SnapshotStatus {
  const known = statuses.filter((status): status is SnapshotStatus => status !== 'unavailable');
  if (known.length === 0) return 'unverified';
  // Only known statuses went in, so the weakest can't be "unavailable".
  return weakestStatus(known) as SnapshotStatus;
}

/** A customised restaurant order, times how many were had. */
export function snapshotFromMeal(meal: CustomisedMeal, quantity: number): Snapshot {
  return {
    nutrients: scaleNutrients(meal.nutrients, quantity),
    priceCents: meal.priceCents === null ? null : Math.round(meal.priceCents * quantity),
    standardDrinks: null,
    status: knownStatus(meal.terms.map((term) => term.status)),
    isComplete: meal.nutritionComplete && !isIncomplete(meal.nutrients),
  };
}

/** Something with per-serve values (a packaged product or a custom food), times a number of serves. */
export function snapshotFromServing(
  perServing: Nutrients,
  serves: number,
  options: {
    pricePerServingCents: number | null;
    standardDrinksPerServing: number | null;
    status: SnapshotStatus;
  },
): Snapshot {
  return {
    nutrients: scaleNutrients(perServing, serves),
    priceCents:
      options.pricePerServingCents === null
        ? null
        : Math.round(options.pricePerServingCents * serves),
    standardDrinks:
      options.standardDrinksPerServing === null ? null : options.standardDrinksPerServing * serves,
    status: options.status,
    isComplete: !isIncomplete(perServing),
  };
}

/** The same entry for a different quantity. Snapshots scale linearly. */
export function rescaleSnapshot(snapshot: Snapshot, from: number, to: number): Snapshot {
  const factor = to / from;
  return {
    ...snapshot,
    nutrients: scaleNutrients(snapshot.nutrients, factor),
    priceCents: snapshot.priceCents === null ? null : Math.round(snapshot.priceCents * factor),
    standardDrinks: snapshot.standardDrinks === null ? null : snapshot.standardDrinks * factor,
  };
}
