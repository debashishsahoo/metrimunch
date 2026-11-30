import { useQuery } from '@tanstack/react-query';
import { servingToPer100, type Nutrients } from '@metrimunch/core';
import { nutrientColumnList, toNutrients } from '@/catalog/nutrition';
import {
  currentSightings,
  fetchPriceHistory,
  fetchSourceDocuments,
  type PriceSighting,
} from '@/catalog/provenance';
import type { VerificationStatus } from '@/catalog/types';
import type { SourceDocument } from '@/components/catalog/SourceCitation';
import { supabase } from '@/lib/supabase';

export interface MenuOption {
  id: string;
  label: string;
  action: 'select' | 'add' | 'remove' | 'swap';
  isDefault: boolean;
  priceCents: number | null;
  delta: Nutrients | null;
  deltaStatus: VerificationStatus | null;
}

export interface MenuGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number | null;
  options: MenuOption[];
}

export interface MenuItemDetail {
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
  groups: MenuGroup[];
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
    groups:modifier_groups(id, name, min_select, max_select, sort_order,
      options:modifier_options(id, label, action, is_default, sort_order)),
    configurations:menu_configurations(id, label, is_standard)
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
  const optionIds = variant.groups.flatMap((group) => group.options.map((option) => option.id));

  const [anchorNutrition, optionNutrition, variantPrices, optionPrices] = await Promise.all([
    standard
      ? supabase
          .from('preferred_nutrition_profiles')
          .select(
            `${nutrientColumnList}, basis, serving_quantity, serving_unit, verification_status, collected_at, last_verified_at, source_document_id`,
          )
          .eq('menu_configuration_id', standard.id)
      : Promise.resolve({ data: [], error: null }),
    optionIds.length > 0
      ? supabase
          .from('preferred_nutrition_profiles')
          .select(
            `${nutrientColumnList}, modifier_option_id, verification_status, source_document_id`,
          )
          .in('modifier_option_id', optionIds)
      : Promise.resolve({ data: [], error: null }),
    fetchPriceHistory('menu_item_variant_id', [variant.id]),
    fetchPriceHistory('modifier_option_id', optionIds),
  ]);
  if (anchorNutrition.error) throw anchorNutrition.error;
  if (optionNutrition.error) throw optionNutrition.error;

  const anchor = anchorNutrition.data.find((row) => row.basis === 'per_serving') ?? null;
  // Some chains publish per-100 g values directly (but no serve weight); prefer those.
  const publishedPer100 = anchorNutrition.data.find((row) => row.basis === 'per_100g') ?? null;
  const perServing = anchor ? toNutrients(anchor) : null;
  const servingGrams = anchor?.serving_unit === 'g' ? anchor.serving_quantity : null;

  const deltas = new Map(optionNutrition.data.map((row) => [row.modifier_option_id, row]));

  const groups: MenuGroup[] = [...variant.groups]
    .sort((a, b) => a.sort_order - b.sort_order)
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
            priceCents: currentSightings(optionPrices.get(option.id) ?? [])[0]?.priceCents ?? null,
            delta: delta ? toNutrients(delta) : null,
            deltaStatus: delta?.verification_status ?? null,
          };
        }),
    }));

  const prices = currentSightings(variantPrices.get(variant.id) ?? []);
  const documentIds = [
    ...(anchor?.source_document_id ? [anchor.source_document_id] : []),
    ...prices.map((price) => price.sourceDocumentId),
  ];
  const documents = await fetchSourceDocuments(documentIds);

  return {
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
    perServing,
    per100g: publishedPer100
      ? toNutrients(publishedPer100)
      : perServing && servingGrams
        ? servingToPer100(perServing, servingGrams)
        : null,
    servingGrams,
    nutritionStatus: anchor?.verification_status ?? null,
    nutritionCheckedAt: anchor ? (anchor.last_verified_at ?? anchor.collected_at) : null,
    prices,
    sources: [...documents.values()],
  };
}

export function useMenuItem(vendorSlug: string, itemSlug: string, sizeSlug: string | null) {
  return useQuery({
    queryKey: ['menu-item', vendorSlug, itemSlug, sizeSlug],
    queryFn: () => fetchMenuItem(vendorSlug, itemSlug, sizeSlug),
  });
}

const SIZE_ORDER = ['kids', 'mini', 'small', 'regular', 'medium', 'large', 'big', 'family'];

/** Orders sizes smallest first; unknown labels keep their relative order at the end. */
export function sizeRank(label: string): number {
  const index = SIZE_ORDER.findIndex((size) => label.toLowerCase().startsWith(size));
  return index === -1 ? SIZE_ORDER.length : index;
}
