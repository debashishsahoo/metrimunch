import { isChooseOne, type Anchor, type MenuModel, type MenuOption } from '../customisation/model';
import { at, METRICS, slot, zeroTotals, type Totals } from './metrics';

/**
 * One extra (or removable standard ingredient) the search can set, with the
 * quantities it may take and what each quantity changes. The effects mirror
 * the calculator exactly: published change × (quantity − what the build
 * already has), and only units beyond the build are charged.
 */
export interface SearchItem {
  option: MenuOption;
  groupId: string;
  inBuild: number;
  quantities: number[];
  effects: Totals[];
  removals: number[];
  extraUnits: number[];
}

export interface ItemContext {
  /** Metric slots that must be known for an option to change. */
  required: number[];
  include: ReadonlySet<string>;
  exclude: ReadonlySet<string>;
}

export interface LeftAlone {
  optionId: string;
  label: string;
  reason: 'nutrition_unpublished' | 'price_unknown';
}

function effectOf(option: MenuOption, change: number): Totals {
  const totals = zeroTotals();
  if (change === 0) return totals;
  METRICS.forEach((metric, index) => {
    if (metric === 'priceCents') {
      totals[index] = change > 0 ? (option.priceCents ?? Number.NaN) * change : 0;
    } else {
      const value = option.delta?.[metric] ?? null;
      totals[index] = value === null ? Number.NaN : value * change;
    }
  });
  return totals;
}

/** The search items for one starting build, and the options it had to leave as they are. */
export function searchItems(
  model: MenuModel,
  anchor: Anchor | null,
  context: ItemContext,
): { items: SearchItem[]; leftAlone: LeftAlone[] } {
  const items: SearchItem[] = [];
  const leftAlone: LeftAlone[] = [];

  for (const group of model.groups) {
    if (isChooseOne(group)) continue;
    for (const option of group.options) {
      const inBuild = option.isDefault || (anchor?.optionIds.includes(option.id) ?? false) ? 1 : 0;
      const nutritionKnown = context.required
        .filter((index) => index !== slot('priceCents'))
        .every((index) => !Number.isNaN(at(effectOf(option, 1), index)));
      const priceKnown =
        !context.required.includes(slot('priceCents')) || option.priceCents !== null;

      let quantities = Array.from({ length: option.maxQuantity + 1 }, (_, q) => q);
      if (context.exclude.has(option.id)) quantities = [0];
      if (context.include.has(option.id)) quantities = quantities.filter((q) => q >= 1);
      if (!nutritionKnown) {
        // Without published figures the only safe choice is to leave it as the build has it.
        quantities = quantities.filter((q) => q === inBuild);
        if (option.maxQuantity > 0) {
          leftAlone.push({
            optionId: option.id,
            label: option.label,
            reason: 'nutrition_unpublished',
          });
        }
      } else if (!priceKnown) {
        quantities = quantities.filter((q) => q <= inBuild);
        leftAlone.push({ optionId: option.id, label: option.label, reason: 'price_unknown' });
      }

      items.push({
        option,
        groupId: group.id,
        inBuild,
        quantities,
        effects: quantities.map((q) => effectOf(option, q - inBuild)),
        removals: quantities.map((q) => Math.max(inBuild - q, 0)),
        extraUnits: quantities.map((q) => Math.max(q - inBuild, 0)),
      });
    }
  }
  return { items, leftAlone };
}

/**
 * For each position, the smallest and largest change the items from there
 * onwards could still make to each metric. These are the search's bounds.
 */
export function suffixRanges(items: SearchItem[]): { low: Totals[]; high: Totals[] } {
  const low: Totals[] = [];
  const high: Totals[] = [];
  let runningLow = zeroTotals();
  let runningHigh = zeroTotals();
  low[items.length] = runningLow;
  high[items.length] = runningHigh;
  for (let i = items.length - 1; i >= 0; i--) {
    const effects = items[i]?.effects ?? [];
    runningLow = runningLow.map(
      (value, m) => value + Math.min(...effects.map((effect) => at(effect, m))),
    );
    runningHigh = runningHigh.map(
      (value, m) => value + Math.max(...effects.map((effect) => at(effect, m))),
    );
    low[i] = runningLow;
    high[i] = runningHigh;
  }
  return { low, high };
}
