import { calculateMeal, closestAnchor, type CustomisedMeal } from '../customisation/calculate';
import {
  isChooseOne,
  type Anchor,
  type MenuGroup,
  type MenuModel,
  type Selection,
} from '../customisation/model';
import { defaultSelection, validateSelection } from '../customisation/selection';
import type { NutrientKey } from '../nutrition/nutrients';
import { describeChanges, bindingLimits, type Change } from './explain';
import { searchItems, suffixRanges, type LeftAlone, type SearchItem } from './items';
import {
  addInto,
  at,
  KCAL,
  PRICE,
  PROTEIN,
  slot,
  subtractInto,
  toTotals,
  type Totals,
} from './metrics';
import { objectiveSpec, type ObjectiveSpec } from './objectives';
import { completenessPresets, requestProblem, type Limits, type OptimiseRequest } from './request';

/** Bumped whenever a change could alter results, so cached results are recomputed. */
export const ENGINE_VERSION = '1';

/** A safety net for unusually large menus; real menus finish far below it. */
const NODE_LIMIT = 2_000_000;
const EPSILON = 1e-9;

export interface Recommendation {
  selection: Selection;
  meal: CustomisedMeal;
  score: number;
  changes: Change[];
  /** Limits the result sits right at, e.g. "Energy at most 600 kcal". */
  binding: string[];
}

export interface OptimiseResult {
  status: 'found' | 'infeasible' | 'invalid_request' | 'no_data';
  message: string | null;
  best: Recommendation | null;
  /** Options the search couldn't change, and why. */
  leftAlone: LeftAlone[];
  /** Starting builds skipped because a choose-one change has no published figures. */
  skippedBuilds: number;
  nodes: number;
  /** False only if the node limit was hit, in which case the result may not be the best. */
  complete: boolean;
}

export interface Candidate {
  selection: Selection;
  score: number;
  changeCount: number;
  priceCents: number;
  key: string;
}

/**
 * Finds the best order for one menu item under a request. Exact: every
 * valid order is either visited or ruled out by a bound that proves it
 * can't win.
 *
 * Choose-one groups (filling, heat) are few, so each combination is tried
 * in turn, starting from the calculator's own result for it. Extras then
 * add up independently, which is what makes branch-and-bound work: at each
 * step the remaining extras can only move each total within a known range.
 */
export function optimise(model: MenuModel, request: OptimiseRequest): OptimiseResult {
  const empty = (status: OptimiseResult['status'], message: string | null): OptimiseResult => ({
    status,
    message,
    best: null,
    leftAlone: [],
    skippedBuilds: 0,
    nodes: 0,
    complete: true,
  });

  const problem = requestProblem(request);
  if (problem) return empty('invalid_request', problem);
  if (model.anchors.length === 0) return empty('no_data', 'This item has no published nutrition.');

  const objective = objectiveSpec(request);
  const rules = completenessPresets[request.completeness];
  const required = requiredSlots(request.limits, objective);
  const include = new Set(request.include ?? []);
  const exclude = new Set(request.exclude ?? []);
  const standard = defaultSelection(model);
  const groupsById = new Map(model.groups.map((group) => [group.id, group]));

  // Held in an object so the recursive search can update it.
  const found: { best: Candidate | null } = { best: null };
  let nodes = 0;
  let skippedBuilds = 0;
  const leftAlone = new Map<string, LeftAlone>();

  for (const picks of chooseOneCombinations(model.groups, include, exclude)) {
    // Start from exactly what the published build contains, so each extra's
    // effect is measured from the same point the calculator measures it.
    const start: Selection = { ...buildExtras(model, closestAnchor(model, picks)), ...picks };
    const base = calculateMeal(model, start);
    const baseTotals = toTotals(base.nutrients, base.priceCents);
    if (!base.nutritionComplete || required.some((index) => Number.isNaN(at(baseTotals, index)))) {
      skippedBuilds++;
      continue;
    }

    const options = searchItems(model, base.anchor, { required, include, exclude });
    for (const entry of options.leftAlone) leftAlone.set(entry.optionId, entry);
    const items = orderForSearch(options.items);
    if (items.some((item) => item.quantities.length === 0)) continue;

    const { low, high } = suffixRanges(items);
    const totals = [...baseTotals];
    const quantities = new Map<string, number>();
    const groupCounts = new Map<string, number>();
    const counts = { removals: 0, extraUnits: 0 };

    const visit = (index: number): void => {
      nodes++;
      if (nodes > NODE_LIMIT) return;
      if (!withinReach(totals, low[index] ?? [], high[index] ?? [], request.limits)) return;
      const best = found.best;
      if (best && !canBeat(objective, totals, low[index] ?? [], high[index] ?? [], best.score)) {
        return;
      }

      const item = items[index];
      if (!item) {
        const candidate = leaf(model, request, objective, standard, picks, quantities, totals);
        if (candidate && (!found.best || isBetter(candidate, found.best))) found.best = candidate;
        return;
      }

      item.quantities.forEach((quantity, q) => {
        const effect = item.effects[q] ?? [];
        const removals = item.removals[q] ?? 0;
        const extraUnits = item.extraUnits[q] ?? 0;
        const chosen = quantity > 0 ? 1 : 0;
        const groupCount = (groupCounts.get(item.groupId) ?? 0) + chosen;
        const group = groupsById.get(item.groupId);
        if (
          counts.removals + removals > rules.maxRemovals ||
          counts.extraUnits + extraUnits > rules.maxExtraUnits ||
          (group?.maxSelect != null && groupCount > group.maxSelect)
        ) {
          return;
        }

        addInto(totals, effect);
        counts.removals += removals;
        counts.extraUnits += extraUnits;
        groupCounts.set(item.groupId, groupCount);
        quantities.set(item.option.id, quantity);

        visit(index + 1);

        subtractInto(totals, effect);
        counts.removals -= removals;
        counts.extraUnits -= extraUnits;
        groupCounts.set(item.groupId, groupCount - chosen);
        quantities.delete(item.option.id);
      });
    };
    visit(0);
  }

  const complete = nodes <= NODE_LIMIT;
  const winner = found.best;
  if (!winner) {
    return {
      ...empty('infeasible', 'No order meets these limits.'),
      leftAlone: [...leftAlone.values()],
      skippedBuilds,
      nodes,
      complete,
    };
  }
  const meal = calculateMeal(model, winner.selection);
  return {
    status: 'found',
    message: null,
    best: {
      selection: winner.selection,
      meal,
      score: winner.score,
      changes: describeChanges(model, standard, winner.selection),
      binding: bindingLimits(meal, request.limits),
    },
    leftAlone: [...leftAlone.values()],
    skippedBuilds,
    nodes,
    complete,
  };
}

function requiredSlots(limits: Limits, objective: ObjectiveSpec): number[] {
  const slots = new Set([KCAL, PROTEIN]);
  if (objective.usesPrice || limits.maxPriceCents !== undefined) slots.add(PRICE);
  for (const key of Object.keys(limits.nutrients ?? {}) as NutrientKey[]) slots.add(slot(key));
  return [...slots];
}

/** Every way to fill the choose-one groups, respecting include and exclude lists. */
function chooseOneCombinations(
  groups: MenuGroup[],
  include: ReadonlySet<string>,
  exclude: ReadonlySet<string>,
): Selection[] {
  let combinations: Selection[] = [{}];
  for (const group of groups.filter(isChooseOne)) {
    const forced = group.options.filter((option) => include.has(option.id));
    const allowed = (forced.length > 0 ? forced : group.options).filter(
      (option) => !exclude.has(option.id),
    );
    combinations = combinations.flatMap((partial) =>
      allowed.map((option) => ({ ...partial, [option.id]: 1 })),
    );
  }
  return combinations;
}

/** The extras a build includes: defaults, plus any the published build lists. */
function buildExtras(model: MenuModel, anchor: Anchor | null): Selection {
  const selection: Record<string, number> = {};
  for (const group of model.groups) {
    if (isChooseOne(group)) continue;
    for (const option of group.options) {
      if (option.isDefault || anchor?.optionIds.includes(option.id)) selection[option.id] = 1;
    }
  }
  return selection;
}

/** Items with the widest effect on protein and energy first, so good orders turn up early. */
function orderForSearch(items: SearchItem[]): SearchItem[] {
  const reach = (item: SearchItem) =>
    Math.max(
      ...item.effects.map(
        (effect) => Math.abs(at(effect, PROTEIN)) + Math.abs(at(effect, KCAL)) / 20,
      ),
    );
  return [...items].sort((a, b) => reach(b) - reach(a) || a.option.id.localeCompare(b.option.id));
}

/** False when no choice of the remaining items can bring the totals inside the limits. */
function withinReach(totals: Totals, low: Totals, high: Totals, limits: Limits): boolean {
  const price = at(totals, PRICE) + at(low, PRICE);
  if (limits.maxPriceCents !== undefined && price > limits.maxPriceCents + EPSILON) return false;
  for (const [key, range] of Object.entries(limits.nutrients ?? {})) {
    const index = slot(key as NutrientKey);
    const lowest = at(totals, index) + at(low, index);
    const highest = at(totals, index) + at(high, index);
    if (range.max !== undefined && lowest > range.max + EPSILON) return false;
    if (range.min !== undefined && highest < range.min - EPSILON) return false;
  }
  return true;
}

function canBeat(
  objective: ObjectiveSpec,
  totals: Totals,
  low: Totals,
  high: Totals,
  bestScore: number,
): boolean {
  const lowest = totals.map((value, m) => value + at(low, m));
  const highest = totals.map((value, m) => value + at(high, m));
  const bound = objective.bound(lowest, highest);
  // Ties are still explored: a tied order with fewer changes should win.
  return Number.isNaN(bound) || bound >= bestScore - EPSILON;
}

function leaf(
  model: MenuModel,
  request: OptimiseRequest,
  objective: ObjectiveSpec,
  standard: Selection,
  picks: Selection,
  quantities: ReadonlyMap<string, number>,
  totals: Totals,
): Candidate | null {
  if (
    !withinReach(
      totals,
      totals.map(() => 0),
      totals.map(() => 0),
      request.limits,
    )
  )
    return null;
  const selection: Record<string, number> = { ...picks };
  for (const [id, quantity] of quantities) if (quantity > 0) selection[id] = quantity;
  // Group minimums, excludes/requires rules and anything else the restaurant wouldn't accept.
  if (validateSelection(model, selection).length > 0) return null;

  const score = objective.score(totals);
  if (Number.isNaN(score)) return null;
  return {
    selection,
    score,
    changeCount: changeCount(standard, selection),
    priceCents: at(totals, PRICE),
    key: selectionKey(selection),
  };
}

export function changeCount(standard: Selection, selection: Selection): number {
  const ids = new Set([...Object.keys(standard), ...Object.keys(selection)]);
  let count = 0;
  for (const id of ids) count += Math.abs((selection[id] ?? 0) - (standard[id] ?? 0));
  // A swap counts as two (one out, one in), which is fine for ranking.
  return count;
}

export function selectionKey(selection: Selection): string {
  return Object.entries(selection)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, quantity]) => `${id}:${String(quantity)}`)
    .join(',');
}

/** Higher score wins; then fewer changes from the standard order, then lower price, then a stable order. */
export function isBetter(a: Candidate, b: Candidate): boolean {
  if (Math.abs(a.score - b.score) > EPSILON) return a.score > b.score;
  if (a.changeCount !== b.changeCount) return a.changeCount < b.changeCount;
  const priceA = Number.isNaN(a.priceCents) ? Number.POSITIVE_INFINITY : a.priceCents;
  const priceB = Number.isNaN(b.priceCents) ? Number.POSITIVE_INFINITY : b.priceCents;
  if (priceA !== priceB) return priceA < priceB;
  return a.key < b.key;
}
