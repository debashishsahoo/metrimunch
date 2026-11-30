import {
  combineNutrients,
  subtractNutrients,
  type WeightedNutrients,
} from '../nutrition/arithmetic';
import { emptyNutrients, zeroNutrients, type Nutrients } from '../nutrition/nutrients';
import {
  isChooseOne,
  weakestStatus,
  type Anchor,
  type DataStatus,
  type MenuGroup,
  type MenuModel,
  type MenuOption,
  type Selection,
} from './model';
import { validateSelection } from './selection';

/** One line of the "how we calculated this" breakdown. */
export interface Term {
  label: string;
  /** Change in nutrients; null when it isn't known. */
  nutrients: Nutrients | null;
  /** Change in price in cents; null when it isn't known. */
  priceCents: number | null;
  status: DataStatus;
  note?: string;
}

export interface CustomisedMeal {
  nutrients: Nutrients;
  priceCents: number | null;
  /** False when at least one change has no published nutrition. */
  nutritionComplete: boolean;
  priceComplete: boolean;
  /** The weakest status among everything that went into the totals. */
  accuracy: DataStatus;
  anchor: Anchor | null;
  terms: Term[];
  problems: string[];
}

/**
 * Totals the nutrition and price of a customised order.
 *
 * Start from the published build closest to the order, then apply each
 * remaining difference: an option's published change, or the difference
 * between two published builds. Anything that can't be worked out from
 * published figures is named and the total is marked incomplete, rather
 * than being treated as zero.
 */
export function calculateMeal(model: MenuModel, selection: Selection): CustomisedMeal {
  const problems = validateSelection(model, selection);
  const anchor = closestAnchor(model, selection);
  const terms: Term[] = [];

  terms.push({
    label: anchor ? anchor.label : 'Standard build',
    nutrients: anchor ? anchor.nutrients : null,
    priceCents: model.basePriceCents,
    status: anchor ? anchor.status : 'unavailable',
    ...(anchor ? {} : { note: 'No published nutrition for this item.' }),
  });

  for (const group of model.groups) {
    if (isChooseOne(group)) {
      const term = chooseOneTerm(model, group, anchor, selection);
      if (term) terms.push(term);
    } else {
      terms.push(...multiTerms(group, anchor, selection));
    }
  }

  const known = terms.filter((term) => term.nutrients !== null);
  const nutrients = anchor
    ? combineNutrients(
        known.map((term): WeightedNutrients => ({
          nutrients: term.nutrients ?? emptyNutrients(),
          factor: 1,
        })),
      )
    : emptyNutrients();
  const prices = terms.map((term) => term.priceCents);
  const knownPrices = prices.filter((price): price is number => price !== null);
  const priceComplete = knownPrices.length === prices.length;

  return {
    nutrients,
    priceCents: priceComplete ? knownPrices.reduce((sum, price) => sum + price, 0) : null,
    nutritionComplete: anchor !== null && known.length === terms.length,
    priceComplete,
    accuracy: weakestStatus(
      terms.map((term) => (term.nutrients === null ? 'unavailable' : term.status)),
    ),
    anchor,
    terms,
    problems,
  };
}

/** The published build that agrees with the most choose-one picks; the standard build wins ties. */
export function closestAnchor(model: MenuModel, selection: Selection): Anchor | null {
  const picks = model.groups
    .filter(isChooseOne)
    .flatMap((group) => group.options.filter((o) => (selection[o.id] ?? 0) > 0).map((o) => o.id));
  let best: Anchor | null = null;
  let bestScore = -1;
  for (const anchor of model.anchors) {
    const score = picks.filter((id) => anchor.optionIds.includes(id)).length;
    if (score > bestScore || (score === bestScore && anchor.isStandard && !best?.isStandard)) {
      best = anchor;
      bestScore = score;
    }
  }
  return best;
}

function chooseOneTerm(
  model: MenuModel,
  group: MenuGroup,
  anchor: Anchor | null,
  selection: Selection,
): Term | null {
  const picked = group.options.find((o) => (selection[o.id] ?? 0) > 0);
  if (!picked) return null;
  const defaultOption = group.options.find((o) => o.isDefault) ?? null;
  const inAnchor = anchor
    ? (group.options.find((o) => anchor.optionIds.includes(o.id)) ?? defaultOption)
    : defaultOption;
  const surcharge = priceOf(picked);

  if (!anchor || !inAnchor || picked.id === inAnchor.id) {
    // Already part of the starting build; only a surcharge can apply.
    return picked.isDefault
      ? null
      : {
          label: picked.label,
          nutrients: zeroNutrients(),
          priceCents: surcharge,
          status: 'official',
        };
  }

  const label = `${group.name}: ${picked.label} instead of ${inAnchor.label}`;
  // Published changes are relative to the group's default option.
  if (picked.delta && inAnchor.isDefault) {
    return {
      label,
      nutrients: picked.delta,
      priceCents: surcharge,
      status: picked.deltaStatus ?? 'official',
    };
  }
  if (inAnchor.delta && picked.isDefault) {
    return {
      label,
      nutrients: subtractNutrients(zeroNutrients(), inAnchor.delta),
      priceCents: surcharge,
      status: inAnchor.deltaStatus ?? 'official',
    };
  }
  if (picked.delta && inAnchor.delta) {
    return {
      label,
      nutrients: subtractNutrients(picked.delta, inAnchor.delta),
      priceCents: surcharge,
      status: weakestStatus([picked.deltaStatus ?? 'official', inAnchor.deltaStatus ?? 'official']),
    };
  }
  const derived = deriveFromAnchors(model, group, inAnchor, picked, anchor);
  if (derived) return { label, priceCents: surcharge, ...derived };
  return {
    label,
    nutrients: null,
    priceCents: surcharge,
    status: 'unavailable',
    note: 'The restaurant publishes no figures for this change.',
  };
}

/**
 * Finds two published builds that differ only in this group and uses their
 * difference. If they match the current build in every other choice the
 * result is exact; otherwise it assumes the change has the same effect
 * regardless of the other choices, and is labelled an estimate.
 */
function deriveFromAnchors(
  model: MenuModel,
  group: MenuGroup,
  from: MenuOption,
  to: MenuOption,
  current: Anchor,
): Pick<Term, 'nutrients' | 'status' | 'note'> | null {
  const groupIds = new Set(group.options.map((o) => o.id));
  const others = (anchor: Anchor) =>
    anchor.optionIds
      .filter((id) => !groupIds.has(id))
      .sort()
      .join('|');
  const pairs: [Anchor, Anchor][] = [];
  for (const a of model.anchors) {
    if (!a.optionIds.includes(from.id)) continue;
    for (const b of model.anchors) {
      if (b.optionIds.includes(to.id) && others(a) === others(b)) pairs.push([a, b]);
    }
  }
  const exact = pairs.find(([a]) => others(a) === others(current));
  const pair = exact ?? pairs[0];
  if (!pair) return null;
  const [a, b] = pair;
  return {
    nutrients: subtractNutrients(b.nutrients, a.nutrients),
    status: exact ? weakestStatus([a.status, b.status, 'official_derived']) : 'estimated',
    note: exact
      ? `Difference between "${b.label}" and "${a.label}".`
      : `Assumes the change is the same as between "${b.label}" and "${a.label}".`,
  };
}

function multiTerms(group: MenuGroup, anchor: Anchor | null, selection: Selection): Term[] {
  const terms: Term[] = [];
  for (const option of group.options) {
    const quantity = selection[option.id] ?? 0;
    // Published builds usually list only the choose-one picks, so a default
    // extra (cheese included as standard) is part of the build either way.
    const inBuild = option.isDefault || (anchor?.optionIds.includes(option.id) ?? false);
    // How many more (or fewer) than the starting build already has.
    const change = quantity - (inBuild ? 1 : 0);
    if (change === 0) continue;

    const nutrients = option.delta
      ? combineNutrients([{ nutrients: option.delta, factor: change }])
      : null;
    // Only units beyond the build are charged; leaving something out isn't refunded.
    const extraUnits = Math.max(change, 0);
    const surcharge =
      extraUnits === 0 ? 0 : option.priceCents === null ? null : option.priceCents * extraUnits;
    terms.push({
      label:
        change < 0
          ? `Without ${option.label}`
          : quantity > 1
            ? `${option.label} × ${String(quantity)}`
            : option.label,
      nutrients,
      priceCents: surcharge,
      status: nutrients === null ? 'unavailable' : (option.deltaStatus ?? 'official'),
      ...(nutrients === null
        ? { note: 'The restaurant publishes no figures for this change.' }
        : {}),
    });
  }
  return terms;
}

function priceOf(option: MenuOption): number | null {
  if (option.priceCents !== null) return option.priceCents;
  // A default choice is part of the base price; an extra with no recorded price is unknown.
  return option.isDefault ? 0 : null;
}
