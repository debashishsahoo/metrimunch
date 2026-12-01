import { useQuery } from '@tanstack/react-query';
import { servingToPer100, type Anchor, type Nutrients, type OptionRule } from '@metrimunch/core';
import { nutrientColumnList, toNutrients } from '@/catalog/nutrition';
import {
  channelLabels,
  currentSightings,
  fetchPriceHistory,
  fetchSourceDocuments,
  type PriceSighting,
} from '@/catalog/provenance';
import type { VerificationStatus } from '@/catalog/types';
import type { SourceDocument } from '@/components/catalog/SourceCitation';
import { supabase } from '@/lib/supabase';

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

export interface MenuItemDetail {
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
  groups: MenuGroupDetail[];
  anchors: Anchor[];
  rules: OptionRule[];
  places: Place[];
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
      options:modifier_options(id, label, action, is_default, max_quantity, sort_order)),
    configurations:menu_configurations(id, label, is_standard,
      options:menu_configuration_options(option_id))
  )`;

/** A store and channel identify where a price applies. */
export function placeKey(sighting: PriceSighting): string {
  return `${sighting.vendorName}|${sighting.locationName ?? ''}|${sighting.channel}`;
}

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

  const anchors: Anchor[] = variant.configurations.flatMap((configuration) => {
    const row = buildNutrition.data.find(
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

  const deltas = new Map(optionNutrition.data.map((row) => [row.modifier_option_id, row]));
  const groups: MenuGroupDetail[] = [...variant.groups]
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
            maxQuantity: option.max_quantity,
            delta: delta ? toNutrients(delta) : null,
            deltaStatus: delta?.verification_status ?? null,
            pricesByPlace: Object.fromEntries(
              currentSightings(optionPrices.get(option.id) ?? []).map((s) => [
                placeKey(s),
                s.priceCents,
              ]),
            ),
          };
        }),
    }));

  const prices = currentSightings(variantPrices.get(variant.id) ?? []);
  const places: Place[] = prices
    .map((sighting) => ({
      key: placeKey(sighting),
      label: `${sighting.locationName ?? sighting.vendorName}, ${channelLabels[sighting.channel].toLowerCase()}`,
      basePriceCents: sighting.priceCents,
    }))
    .sort((a, b) => a.basePriceCents - b.basePriceCents);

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
    rules: rules.data.map((rule) => ({
      optionId: rule.option_id,
      otherOptionId: rule.other_option_id,
      type: rule.rule_type,
    })),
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
