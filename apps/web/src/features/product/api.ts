import { useQuery } from '@tanstack/react-query';
import {
  per100ToServing,
  servingToPer100,
  standardDrinks,
  type NutritionBasis,
  type Nutrients,
} from '@metrimunch/core';
import { nutrientColumnList, toNutrients } from '@/catalog/nutrition';
import { currentSightings, type PriceSighting } from '@/catalog/prices';
import { fetchPriceHistory, fetchSourceDocuments } from '@/catalog/provenance';
import {
  toCatalogEntry,
  type CatalogEntry,
  type ServingUnit,
  type VerificationStatus,
} from '@/catalog/types';
import type { SourceDocument } from '@/components/catalog/SourceCitation';
import { supabase } from '@/lib/supabase';

export interface AlcoholFacts {
  beverageType: string;
  abvPercent: number;
  containerMl: number | null;
  standardDrinks: number | null;
  standardDrinksSource: 'label' | 'calculated' | null;
}

export interface ProductDetail {
  /** This pack's id, which is also its catalog entry id. */
  variantId: string;
  name: string;
  brandName: string;
  categoryName: string | null;
  categorySlug: string | null;
  packDescription: string;
  description: string | null;
  isSample: boolean;
  servingQuantity: number | null;
  servingUnit: ServingUnit | null;
  perServing: Nutrients | null;
  per100: Nutrients | null;
  per100Unit: 'g' | 'ml';
  nutritionIsScaled: boolean;
  nutritionStatus: VerificationStatus | null;
  nutritionCheckedAt: string | null;
  alcohol: AlcoholFacts | null;
  barcodes: string[];
  currentPrices: PriceSighting[];
  olderPrices: PriceSighting[];
  packs: (CatalogEntry & { isCurrent: boolean })[];
  sources: SourceDocument[];
}

const variantSelect = `
  id, slug, pack_description, serving_quantity, serving_unit, unit_measure,
  product:products!inner(id, name, flavour, description, is_sample,
    brand:brands!inner(name, is_sample),
    category:product_categories(name, slug),
    alcohol:alcohol_attributes(beverage_type, abv_percent)),
  container:alcohol_container_attributes(container_volume_ml, labelled_standard_drinks),
  barcodes:product_barcodes(gtin)`;

async function fetchProduct(slug: string): Promise<ProductDetail | null> {
  const { data: variant, error } = await supabase
    .from('product_variants')
    .select(variantSelect)
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  if (!variant) return null;

  const { product } = variant;

  const [profiles, siblings, priceHistory] = await Promise.all([
    supabase
      .from('preferred_nutrition_profiles')
      .select(
        `${nutrientColumnList}, basis, verification_status, collected_at, last_verified_at, source_document_id`,
      )
      .eq('product_id', product.id),
    supabase
      .from('product_variants')
      .select('id')
      .eq('product_id', product.id)
      .eq('status', 'active'),
    fetchPriceHistory('product_variant_id', [variant.id]),
  ]);
  if (profiles.error) throw profiles.error;
  if (siblings.error) throw siblings.error;

  const packEntries = await supabase
    .from('catalog_entries')
    .select('*')
    .in(
      'entry_id',
      siblings.data.map((sibling) => sibling.id),
    )
    .order('price_per_serving_cents', { ascending: true, nullsFirst: false });
  if (packEntries.error) throw packEntries.error;

  const servingRow = profiles.data.find((row) => row.basis === 'per_serving');
  const per100Row = profiles.data.find(
    (row) => row.basis === 'per_100g' || row.basis === 'per_100ml',
  );
  const per100Unit = per100Row?.basis === 'per_100ml' || variant.unit_measure === 'ml' ? 'ml' : 'g';

  let perServing = servingRow ? toNutrients(servingRow) : null;
  let per100 = per100Row ? toNutrients(per100Row) : null;
  let nutritionIsScaled = false;

  if (
    !perServing &&
    per100 &&
    per100Row &&
    variant.serving_quantity !== null &&
    variant.serving_unit !== null
  ) {
    perServing = per100ToServing(
      per100,
      per100Row.basis as NutritionBasis,
      variant.serving_quantity,
      variant.serving_unit,
    );
    nutritionIsScaled = perServing !== null;
  }
  if (
    !per100 &&
    perServing &&
    variant.serving_quantity !== null &&
    variant.serving_unit !== 'each'
  ) {
    per100 = servingToPer100(perServing, variant.serving_quantity);
  }

  const shownProfile = servingRow ?? per100Row ?? null;
  const history = priceHistory.get(variant.id) ?? [];
  const current = currentSightings(history);
  const documents = await fetchSourceDocuments([
    ...(shownProfile?.source_document_id ? [shownProfile.source_document_id] : []),
    ...current.map((price) => price.sourceDocumentId),
  ]);

  const alcohol = product.alcohol
    ? {
        beverageType: product.alcohol.beverage_type,
        abvPercent: product.alcohol.abv_percent,
        containerMl: variant.container?.container_volume_ml ?? null,
        ...describeStandardDrinks(
          variant.container?.labelled_standard_drinks ?? null,
          variant.container?.container_volume_ml ?? null,
          product.alcohol.abv_percent,
        ),
      }
    : null;

  return {
    variantId: variant.id,
    name: product.flavour ? `${product.name} ${product.flavour}` : product.name,
    brandName: product.brand.name,
    categoryName: product.category?.name ?? null,
    categorySlug: product.category?.slug ?? null,
    packDescription: variant.pack_description,
    description: product.description,
    isSample: product.is_sample || product.brand.is_sample,
    servingQuantity: variant.serving_quantity,
    servingUnit: variant.serving_unit,
    perServing,
    per100,
    per100Unit,
    nutritionIsScaled,
    nutritionStatus: shownProfile?.verification_status ?? null,
    nutritionCheckedAt: shownProfile
      ? (shownProfile.last_verified_at ?? shownProfile.collected_at)
      : null,
    alcohol,
    barcodes: variant.barcodes.map((barcode) => barcode.gtin),
    currentPrices: current,
    olderPrices: history.filter((sighting) => !current.includes(sighting)),
    packs: packEntries.data
      .map(toCatalogEntry)
      .filter((entry): entry is CatalogEntry => entry !== null)
      .map((entry) => ({ ...entry, isCurrent: entry.id === variant.id })),
    sources: [...documents.values()],
  };
}

/** Prefers the label's figure, which is what the law requires; falls back to the standard formula. */
function describeStandardDrinks(
  labelled: number | null,
  containerMl: number | null,
  abvPercent: number,
): Pick<AlcoholFacts, 'standardDrinks' | 'standardDrinksSource'> {
  if (labelled !== null) return { standardDrinks: labelled, standardDrinksSource: 'label' };
  if (containerMl !== null)
    return {
      standardDrinks: standardDrinks(containerMl, abvPercent),
      standardDrinksSource: 'calculated',
    };
  return { standardDrinks: null, standardDrinksSource: null };
}

export function useProduct(slug: string) {
  return useQuery({ queryKey: ['product', slug], queryFn: () => fetchProduct(slug) });
}
