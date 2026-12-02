import { queryOptions, useQuery } from '@tanstack/react-query';
import { servingToPer100, type Nutrients } from '@metrimunch/core';
import {
  menuConfigurationsSelect,
  menuGroupsSelect,
  toAnchors,
  toMenuGroups,
  toPlaces,
  toRules,
  type MenuStructure,
} from '@/catalog/menu';
import { nutrientColumnList, toNutrients } from '@/catalog/nutrition';
import { currentSightings, type PriceSighting } from '@/catalog/prices';
import { fetchPriceHistory, fetchSourceDocuments } from '@/catalog/provenance';
import type { VerificationStatus } from '@/catalog/types';
import type { SourceDocument } from '@/components/catalog/SourceCitation';
import { supabase } from '@/lib/supabase';

export interface MenuItemDetail extends MenuStructure {
  /** The selected size's id; it's also the catalog entry id when this is the default size. */
  variantId: string;
  isDefaultSize: boolean;
  name: string;
  description: string | null;
  vendorName: string;
  vendorSlug: string;
  categoryName: string | null;
  isSample: boolean;
  sizes: { slug: string; label: string }[];
  selectedSize: string;
  standardBuildLabel: string | null;
  components: { name: string; portion: string | null }[];
  perServing: Nutrients | null;
  per100g: Nutrients | null;
  servingGrams: number | null;
  nutritionStatus: VerificationStatus | null;
  nutritionCheckedAt: string | null;
  prices: PriceSighting[];
  sources: SourceDocument[];
}

const itemSelect = `
  id, name, description, is_sample,
  vendor:vendors!inner(slug, name, is_sample),
  category:menu_categories(name),
  variants:menu_item_variants(
    id, slug, size_label, is_default,
    components:variant_components(portion_quantity, portion_unit, component:components!inner(name)),
    ${menuGroupsSelect},
    ${menuConfigurationsSelect}
  )`;

async function fetchMenuItem(
  vendorSlug: string,
  itemSlug: string,
  sizeSlug: string | null,
): Promise<MenuItemDetail | null> {
  const { data: item, error } = await supabase
    .from('menu_items')
    .select(itemSelect)
    .eq('slug', itemSlug)
    .eq('vendor.slug', vendorSlug)
    .maybeSingle();
  if (error) throw error;
  if (!item) return null;

  const variant =
    item.variants.find((candidate) => candidate.slug === sizeSlug) ??
    item.variants.find((candidate) => candidate.is_default) ??
    item.variants[0];
  if (!variant) return null;

  const standard =
    variant.configurations.find((configuration) => configuration.is_standard) ?? null;
  const configurationIds = variant.configurations.map((configuration) => configuration.id);
  const optionIds = variant.groups.flatMap((group) => group.options.map((option) => option.id));

  const [buildNutrition, optionNutrition, rules, variantPrices, optionPrices] = await Promise.all([
    configurationIds.length > 0
      ? supabase
          .from('preferred_nutrition_profiles')
          .select(
            `${nutrientColumnList}, menu_configuration_id, basis, serving_quantity, serving_unit, verification_status, collected_at, last_verified_at, source_document_id`,
          )
          .in('menu_configuration_id', configurationIds)
      : Promise.resolve({ data: [], error: null }),
    optionIds.length > 0
      ? supabase
          .from('preferred_nutrition_profiles')
          .select(
            `${nutrientColumnList}, modifier_option_id, verification_status, source_document_id`,
          )
          .in('modifier_option_id', optionIds)
      : Promise.resolve({ data: [], error: null }),
    optionIds.length > 0
      ? supabase
          .from('modifier_option_rules')
          .select('option_id, other_option_id, rule_type')
          .in('option_id', optionIds)
      : Promise.resolve({ data: [], error: null }),
    fetchPriceHistory('menu_item_variant_id', [variant.id]),
    fetchPriceHistory('modifier_option_id', optionIds),
  ]);
  if (buildNutrition.error) throw buildNutrition.error;
  if (optionNutrition.error) throw optionNutrition.error;
  if (rules.error) throw rules.error;

  const standardRows = buildNutrition.data.filter(
    (row) => row.menu_configuration_id === standard?.id,
  );
  const anchorRow = standardRows.find((row) => row.basis === 'per_serving') ?? null;
  // Some chains publish per-100 g values directly (but no serve weight); prefer those.
  const publishedPer100 = standardRows.find((row) => row.basis === 'per_100g') ?? null;
  const perServing = anchorRow ? toNutrients(anchorRow) : null;
  const servingGrams = anchorRow?.serving_unit === 'g' ? anchorRow.serving_quantity : null;

  const anchors = toAnchors(variant.configurations, buildNutrition.data);
  const groups = toMenuGroups(variant.groups, optionNutrition.data, optionPrices);

  const prices = currentSightings(variantPrices.get(variant.id) ?? []);
  const places = toPlaces(prices);

  // Cite every document a customised total can draw on, not just the standard build's.
  const optionSightings = [...optionPrices.values()].flatMap((history) =>
    currentSightings(history),
  );
  const documents = await fetchSourceDocuments([
    ...buildNutrition.data.map((row) => row.source_document_id),
    ...optionNutrition.data.map((row) => row.source_document_id),
    ...prices.map((price) => price.sourceDocumentId),
    ...optionSightings.map((price) => price.sourceDocumentId),
  ]);

  return {
    variantId: variant.id,
    isDefaultSize: variant.is_default,
    name: item.name,
    description: item.description,
    vendorName: item.vendor.name,
    vendorSlug: item.vendor.slug,
    categoryName: item.category?.name ?? null,
    isSample: item.is_sample || item.vendor.is_sample,
    sizes: [...item.variants]
      .sort((a, b) => sizeRank(a.size_label) - sizeRank(b.size_label))
      .map((candidate) => ({ slug: candidate.slug, label: candidate.size_label })),
    selectedSize: variant.slug,
    standardBuildLabel: standard?.label ?? null,
    components: variant.components.map((entry) => ({
      name: entry.component.name,
      portion:
        entry.portion_quantity === null
          ? null
          : `${String(entry.portion_quantity)} ${entry.portion_unit ?? ''}`.trim(),
    })),
    groups,
    anchors,
    rules: toRules(rules.data),
    places,
    perServing,
    per100g: publishedPer100
      ? toNutrients(publishedPer100)
      : perServing && servingGrams
        ? servingToPer100(perServing, servingGrams)
        : null,
    servingGrams,
    nutritionStatus: anchorRow?.verification_status ?? null,
    nutritionCheckedAt: anchorRow ? (anchorRow.last_verified_at ?? anchorRow.collected_at) : null,
    prices,
    sources: [...documents.values()],
  };
}

export function menuItemQuery(vendorSlug: string, itemSlug: string, sizeSlug: string | null) {
  return queryOptions({
    queryKey: ['menu-item', vendorSlug, itemSlug, sizeSlug],
    queryFn: () => fetchMenuItem(vendorSlug, itemSlug, sizeSlug),
  });
}

export function useMenuItem(vendorSlug: string, itemSlug: string, sizeSlug: string | null) {
  return useQuery(menuItemQuery(vendorSlug, itemSlug, sizeSlug));
}

const SIZE_ORDER = ['kids', 'mini', 'small', 'regular', 'medium', 'large', 'big', 'family'];

/** Orders sizes smallest first; unknown labels keep their relative order at the end. */
export function sizeRank(label: string): number {
  const index = SIZE_ORDER.findIndex((size) => label.toLowerCase().startsWith(size));
  return index === -1 ? SIZE_ORDER.length : index;
}
