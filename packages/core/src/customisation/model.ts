import type { Nutrients } from '../nutrition/nutrients';

/** How a value was obtained, from most to least trustworthy. "unavailable" means unknown. */
export type DataStatus =
  | 'official'
  | 'manually_verified'
  | 'official_derived'
  | 'third_party'
  | 'manually_collected'
  | 'estimated'
  | 'unverified'
  | 'unavailable';

const STATUS_RANK: Record<DataStatus, number> = {
  official: 0,
  manually_verified: 1,
  official_derived: 2,
  third_party: 3,
  manually_collected: 4,
  estimated: 5,
  unverified: 6,
  unavailable: 7,
};

/** The least trustworthy of several statuses: a result is only as good as its weakest input. */
export function weakestStatus(statuses: DataStatus[]): DataStatus {
  return statuses.reduce<DataStatus>(
    (weakest, status) => (STATUS_RANK[status] > STATUS_RANK[weakest] ? status : weakest),
    'official',
  );
}

export interface MenuOption {
  id: string;
  label: string;
  action: 'select' | 'add' | 'remove' | 'swap';
  isDefault: boolean;
  maxQuantity: number;
  /**
   * What choosing this option changes. For a choose-one group it is relative
   * to the group's default option (GYG's "For spicy add" is relative to mild).
   */
  delta: Nutrients | null;
  deltaStatus: DataStatus | null;
  /** Surcharge on top of the base price; null when no price has been recorded. */
  priceCents: number | null;
}

export interface MenuGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number | null;
  options: MenuOption[];
}

/** A build the restaurant publishes nutrition for, identified by its chosen options. */
export interface Anchor {
  id: string;
  label: string;
  optionIds: string[];
  nutrients: Nutrients;
  status: DataStatus;
  isStandard: boolean;
}

export interface OptionRule {
  optionId: string;
  otherOptionId: string;
  type: 'excludes' | 'requires';
}

export interface MenuModel {
  groups: MenuGroup[];
  anchors: Anchor[];
  rules: OptionRule[];
  /** Price of the standard build at the chosen store; null when not recorded. */
  basePriceCents: number | null;
}

/** Option id → quantity. Options not listed are not chosen. */
export type Selection = Readonly<Record<string, number>>;

export function isChooseOne(group: MenuGroup): boolean {
  return group.minSelect === 1 && group.maxSelect === 1;
}
