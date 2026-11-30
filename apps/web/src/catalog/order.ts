import { validateSelection, type MenuModel, type Selection } from '@metrimunch/core';

/**
 * A customised order in a link, as "optionId:quantity,…". The optimiser writes
 * it; the menu item page reads it back.
 */

/** Writes an order for a link. */
export function orderParam(selection: Selection): string {
  return Object.entries(selection)
    .map(([id, quantity]) => `${id}:${String(quantity)}`)
    .join(',');
}

/** Reads "optionId:quantity,…" from a link, only if the restaurant would accept that order. */
export function orderFromParam(model: MenuModel, value: string | null): Selection | null {
  if (!value) return null;
  const entries = value.split(',').map((part) => {
    const [id = '', quantity = ''] = part.split(':');
    return [id, Number(quantity)] as const;
  });
  const selection: Selection = Object.fromEntries(entries);
  return validateSelection(model, selection).length === 0 ? selection : null;
}
