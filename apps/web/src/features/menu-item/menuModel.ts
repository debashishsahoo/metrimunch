import type { MenuModel } from '@metrimunch/core';
import type { MenuItemDetail } from './api';

/**
 * The calculator's view of one size at one place. Option prices only count
 * when they were recorded at the same store and channel as the base price;
 * mixing stores would produce a price no store actually charges.
 */
export function buildMenuModel(detail: MenuItemDetail, placeKey: string | null): MenuModel {
  const place = detail.places.find((candidate) => candidate.key === placeKey) ?? null;
  return {
    basePriceCents: place?.basePriceCents ?? null,
    anchors: detail.anchors,
    rules: detail.rules,
    groups: detail.groups.map((group) => ({
      id: group.id,
      name: group.name,
      minSelect: group.minSelect,
      maxSelect: group.maxSelect,
      options: group.options.map((option) => ({
        id: option.id,
        label: option.label,
        action: option.action,
        isDefault: option.isDefault,
        maxQuantity: option.maxQuantity,
        delta: option.delta,
        deltaStatus: option.deltaStatus,
        priceCents: place ? (option.pricesByPlace[place.key] ?? null) : null,
      })),
    })),
  };
}
