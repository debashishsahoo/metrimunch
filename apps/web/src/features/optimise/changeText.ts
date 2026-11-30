import type { Change } from '@metrimunch/core';

/** A change from the standard order, as someone would say it at the counter. */
export function changeText(change: Change): string {
  switch (change.kind) {
    case 'swapped':
      return `${change.to} instead of ${change.from}`;
    case 'added': {
      // Options named as actions ("No rice", "Swap white rice for brown") read as they are.
      const text =
        change.action === 'add' || change.action === 'select'
          ? `Add ${change.label}`
          : change.label;
      return change.quantity > 1 ? `${text} × ${String(change.quantity)}` : text;
    }
    case 'removed':
      return `Leave out ${change.label}`;
    case 'more':
      return `${change.label} × ${String(change.quantity)}`;
  }
}
