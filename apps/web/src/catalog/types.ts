import type { Database } from '@/lib/database.types';
import type { CatalogKind } from './filters';

type CatalogRow = Database['public']['Views']['catalog_entries']['Row'];
export type VerificationStatus = Database['public']['Enums']['verification_status'];
export type ServingUnit = Database['public']['Enums']['serving_unit'];
export type PriceChannel = Database['public']['Enums']['price_channel'];

/** A browsable item as the UI uses it. Nutrient and price fields are null when not available. */
export interface CatalogEntry {
  id: string;
  kind: CatalogKind;
  href: string;
  name: string;
  detail: string | null;
  makerName: string;
  categoryName: string | null;
  isSample: boolean;
  servingQuantity: number | null;
  servingUnit: ServingUnit | null;
  energyKcal: number | null;
  proteinG: number | null;
  nutritionStatus: VerificationStatus | null;
  nutritionIsScaled: boolean;
  priceCents: number | null;
  pricePerServingCents: number | null;
  priceLocationName: string | null;
  priceStatus: VerificationStatus | null;
  priceSeenAt: string | null;
  proteinPerDollar: number | null;
  unitPriceCents: number | null;
  unitPriceMeasure: ServingUnit | null;
  standardDrinks: number | null;
}

/**
 * Views can't declare NOT NULL, so generated types mark every column
 * nullable. The identity columns are always present; anything else stays
 * nullable on purpose.
 */
export function toCatalogEntry(row: CatalogRow): CatalogEntry | null {
  if (!row.entry_id || !row.kind || !row.slug || !row.name || !row.maker_name) return null;

  const href =
    row.kind === 'restaurant' && row.vendor_slug
      ? `/menu/${row.vendor_slug}/${row.slug}`
      : `/product/${row.slug}`;

  return {
    id: row.entry_id,
    kind: row.kind,
    href,
    name: row.name,
    detail: row.detail,
    makerName: row.maker_name,
    categoryName: row.category_name,
    isSample: row.is_sample ?? false,
    servingQuantity: row.serving_quantity,
    servingUnit: row.serving_unit,
    energyKcal: row.energy_kcal,
    proteinG: row.protein_g,
    nutritionStatus: row.nutrition_status,
    nutritionIsScaled: row.nutrition_is_scaled ?? false,
    priceCents: row.price_cents,
    pricePerServingCents: row.price_per_serving_cents,
    priceLocationName: row.price_location_name,
    priceStatus: row.price_status,
    priceSeenAt: row.price_seen_at,
    proteinPerDollar: row.protein_per_dollar,
    unitPriceCents: row.unit_price_cents,
    unitPriceMeasure: row.unit_price_measure,
    standardDrinks: row.standard_drinks,
  };
}
