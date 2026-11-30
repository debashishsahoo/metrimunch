import type { Anchor, MenuModel, Nutrients, OptionRule } from '@metrimunch/core';
import { toNutrients, type NutrientColumns } from './nutrition';
import { channelLabels, currentSightings, type PriceSighting } from './prices';
import type { VerificationStatus } from './types';

/**
 * Turning database rows for a restaurant menu into the calculator's model.
 * Shared by the menu item page (one item) and the optimiser (every item).
 */

export interface MenuOptionDetail {
  id: string;
  label: string;
  action: 'select' | 'add' | 'remove' | 'swap';
  isDefault: boolean;
  maxQuantity: number;
  delta: Nutrients | null;
  deltaStatus: VerificationStatus | null;
  /** Price by place key; a place missing here means no price was recorded there. */
  pricesByPlace: Record<string, number>;
}

export interface MenuGroupDetail {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number | null;
  options: MenuOptionDetail[];
}

/** A store and ordering channel with a recorded price for this size. */
export interface Place {
  key: string;
  label: string;
  basePriceCents: number;
}

/** Everything the calculator needs for one size of one menu item. */
export interface MenuStructure {
  groups: MenuGroupDetail[];
  anchors: Anchor[];
  rules: OptionRule[];
  places: Place[];
}

/** The modifier groups embedded in a variant query. */
export const menuGroupsSelect = `groups:modifier_groups(id, name, min_select, max_select, sort_order,
      options:modifier_options(id, label, action, is_default, max_quantity, sort_order, status))`;
export const menuConfigurationsSelect = `configurations:menu_configurations(id, label, is_standard,
      options:menu_configuration_options(option_id))`;

interface GroupRow {
  id: string;
  name: string;
  min_select: number;
  max_select: number | null;
  sort_order: number;
  options: {
    id: string;
    label: string;
    action: MenuOptionDetail['action'];
    is_default: boolean;
    max_quantity: number;
    sort_order: number;
    status: 'active' | 'discontinued';
  }[];
}

interface ConfigurationRow {
  id: string;
  label: string;
  is_standard: boolean;
  options: { option_id: string }[];
}

export interface BuildNutritionRow extends NutrientColumns {
  menu_configuration_id: string | null;
  basis: string;
  verification_status: VerificationStatus | null;
}

export interface OptionNutritionRow extends NutrientColumns {
  modifier_option_id: string | null;
  verification_status: VerificationStatus | null;
}

interface RuleRow {
  option_id: string;
  other_option_id: string;
  rule_type: OptionRule['type'];
}

/** A store and channel identify where a price applies. */
export function placeKey(sighting: PriceSighting): string {
  return `${sighting.vendorName}|${sighting.locationName ?? ''}|${sighting.channel}`;
}

export function toMenuGroups(
  groups: GroupRow[],
  optionNutrition: OptionNutritionRow[],
  optionPrices: ReadonlyMap<string, PriceSighting[]>,
): MenuGroupDetail[] {
  const deltas = new Map(optionNutrition.map((row) => [row.modifier_option_id, row]));
  return (
    [...groups]
      .sort((a, b) => a.sort_order - b.sort_order)
      // Options the restaurant no longer offers are kept for history but not shown.
      .map((group) => ({ ...group, options: group.options.filter((o) => o.status === 'active') }))
      .filter((group) => group.options.length > 0)
      .map((group) => ({
        id: group.id,
        name: group.name,
        minSelect: group.min_select,
        maxSelect: group.max_select,
        options: [...group.options]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((option) => {
            const delta = deltas.get(option.id);
            return {
              id: option.id,
              label: option.label,
              action: option.action,
              isDefault: option.is_default,
              maxQuantity: option.max_quantity,
              delta: delta ? toNutrients(delta) : null,
              deltaStatus: delta?.verification_status ?? null,
              pricesByPlace: Object.fromEntries(
                currentSightings(optionPrices.get(option.id) ?? []).map((sighting) => [
                  placeKey(sighting),
                  sighting.priceCents,
                ]),
              ),
            };
          }),
      }))
  );
}

/** Every published build with per-serve nutrition becomes a starting point for the calculator. */
export function toAnchors(
  configurations: ConfigurationRow[],
  buildNutrition: BuildNutritionRow[],
): Anchor[] {
  return configurations.flatMap((configuration) => {
    const row = buildNutrition.find(
      (candidate) =>
        candidate.menu_configuration_id === configuration.id && candidate.basis === 'per_serving',
    );
    if (!row?.verification_status) return [];
    return [
      {
        id: configuration.id,
        label: configuration.label,
        optionIds: configuration.options.map((option) => option.option_id),
        nutrients: toNutrients(row),
        status: row.verification_status,
        isStandard: configuration.is_standard,
      },
    ];
  });
}

export function toRules(rows: RuleRow[]): OptionRule[] {
  return rows.map((rule) => ({
    optionId: rule.option_id,
    otherOptionId: rule.other_option_id,
    type: rule.rule_type,
  }));
}

/** The places this size has a current price at, cheapest first. */
export function toPlaces(currentPrices: PriceSighting[]): Place[] {
  return currentPrices
    .map((sighting) => ({
      key: placeKey(sighting),
      label: `${sighting.locationName ?? sighting.vendorName}, ${channelLabels[sighting.channel].toLowerCase()}`,
      basePriceCents: sighting.priceCents,
    }))
    .sort((a, b) => a.basePriceCents - b.basePriceCents);
}

/**
 * The calculator's view of one size at one place. Option prices only count
 * when they were recorded at the same store and channel as the base price;
 * mixing stores would produce a price no store actually charges.
 */
export function buildMenuModel(menu: MenuStructure, placeKey: string | null): MenuModel {
  const place = menu.places.find((candidate) => candidate.key === placeKey) ?? null;
  return {
    basePriceCents: place?.basePriceCents ?? null,
    anchors: menu.anchors,
    rules: menu.rules,
    groups: menu.groups.map((group) => ({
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
