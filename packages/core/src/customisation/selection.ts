import { isChooseOne, type MenuModel, type Selection } from './model';

/** The standard order: every default option, once. */
export function defaultSelection(model: MenuModel): Selection {
  const selection: Record<string, number> = {};
  for (const group of model.groups) {
    for (const option of group.options) {
      if (option.isDefault) selection[option.id] = 1;
    }
  }
  return selection;
}

/** True when two selections order the same things, whatever order they were picked in. */
export function sameSelection(a: Selection, b: Selection): boolean {
  const chosen = (selection: Selection) =>
    Object.entries(selection)
      .filter(([, quantity]) => quantity > 0)
      .sort(([x], [y]) => x.localeCompare(y));
  return JSON.stringify(chosen(a)) === JSON.stringify(chosen(b));
}

/** Reasons the restaurant wouldn't accept this order. An empty list means it's valid. */
export function validateSelection(model: MenuModel, selection: Selection): string[] {
  const problems: string[] = [];
  const known = new Map(
    model.groups.flatMap((group) => group.options.map((o) => [o.id, o] as const)),
  );

  for (const [optionId, quantity] of Object.entries(selection)) {
    const option = known.get(optionId);
    if (!option) {
      problems.push(`Unknown option ${optionId}.`);
      continue;
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      problems.push(`${option.label}: quantity must be a whole number.`);
    } else if (quantity > option.maxQuantity) {
      problems.push(`${option.label}: at most ${String(option.maxQuantity)}.`);
    }
  }

  for (const group of model.groups) {
    const chosen = group.options.filter((option) => (selection[option.id] ?? 0) > 0);
    if (isChooseOne(group) && chosen.length !== 1) {
      problems.push(`${group.name}: choose exactly one.`);
    } else if (chosen.length < group.minSelect) {
      problems.push(`${group.name}: choose at least ${String(group.minSelect)}.`);
    } else if (group.maxSelect !== null && chosen.length > group.maxSelect) {
      problems.push(`${group.name}: choose at most ${String(group.maxSelect)}.`);
    }
  }

  for (const rule of model.rules) {
    const has = (selection[rule.optionId] ?? 0) > 0;
    const hasOther = (selection[rule.otherOptionId] ?? 0) > 0;
    const label = known.get(rule.optionId)?.label ?? rule.optionId;
    const otherLabel = known.get(rule.otherOptionId)?.label ?? rule.otherOptionId;
    if (rule.type === 'excludes' && has && hasOther) {
      problems.push(`${label} can't be combined with ${otherLabel}.`);
    }
    if (rule.type === 'requires' && has && !hasOther) {
      problems.push(`${label} needs ${otherLabel}.`);
    }
  }
  return problems;
}

/** Sets one choose-one group to an option, clearing its siblings. */
export function chooseOne(model: MenuModel, selection: Selection, optionId: string): Selection {
  const group = model.groups.find((g) => g.options.some((o) => o.id === optionId));
  if (!group) return selection;
  const siblings = new Set(group.options.map((o) => o.id));
  const kept = Object.entries(selection).filter(([id]) => !siblings.has(id));
  return Object.fromEntries([...kept, [optionId, 1]]);
}

/** Sets an option's quantity, removing it at zero. */
export function setQuantity(selection: Selection, optionId: string, quantity: number): Selection {
  const kept = Object.entries(selection).filter(([id]) => id !== optionId);
  return Object.fromEntries(quantity > 0 ? [...kept, [optionId, quantity]] : kept);
}
