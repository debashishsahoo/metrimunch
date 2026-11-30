import type { QueryData } from '@supabase/supabase-js';
import { fetchAllPages } from '@/lib/paging';
import { supabase } from '@/lib/supabase';
import {
  menuConfigurationsSelect,
  menuGroupsSelect,
  toAnchors,
  toMenuGroups,
  toPlaces,
  toRules,
  type BuildNutritionRow,
  type MenuStructure,
  type OptionNutritionRow,
} from './menu';
import { nutrientColumnList } from './nutrition';
import { currentSightings, type PriceSighting } from './prices';
import { fetchAllPriceHistory, fetchPriceHistory } from './provenance';

/** One size of one menu item, with everything the calculator needs. */
export interface LoadedMenuItem {
  variantId: string;
  name: string;
  sizeLabel: string;
  isDefaultSize: boolean;
  vendorName: string;
  vendorSlug: string;
  href: string;
  isSample: boolean;
  menu: MenuStructure;
}

const variantSelect = `
  id, slug, size_label, is_default,
  item:menu_items!inner(name, slug, is_sample, status,
    vendor:vendors!inner(slug, name, is_sample)),
  ${menuGroupsSelect},
  ${menuConfigurationsSelect}`;

/** A fresh query for variants with their menu structure; filters are added per use. */
const variantsQuery = () => supabase.from('menu_item_variants').select(variantSelect);
type VariantRow = QueryData<ReturnType<typeof variantsQuery>>[number];

const buildNutritionColumns = `${nutrientColumnList}, menu_configuration_id, basis, verification_status`;
const optionNutritionColumns = `${nutrientColumnList}, modifier_option_id, verification_status`;

interface Related {
  buildNutrition: BuildNutritionRow[];
  optionNutrition: OptionNutritionRow[];
  rules: Parameters<typeof toRules>[0];
  variantPrices: ReadonlyMap<string, PriceSighting[]>;
  optionPrices: ReadonlyMap<string, PriceSighting[]>;
}

/**
 * Every active menu item size (for the optimiser). A handful of bulk reads
 * rather than one request per item: the whole menu catalogue is a few
 * thousand rows.
 */
export async function fetchAllMenuItems(): Promise<LoadedMenuItem[]> {
  const [variants, buildNutrition, optionNutrition, rules, variantPrices, optionPrices] =
    await Promise.all([
      fetchAllPages((from, to) =>
        variantsQuery()
          .eq('status', 'active')
          .eq('item.status', 'active')
          .order('id')
          .range(from, to),
      ),
      fetchAllPages((from, to) =>
        supabase
          .from('preferred_nutrition_profiles')
          .select(buildNutritionColumns)
          .not('menu_configuration_id', 'is', null)
          .eq('basis', 'per_serving')
          .order('id')
          .range(from, to),
      ),
      fetchAllPages((from, to) =>
        supabase
          .from('preferred_nutrition_profiles')
          .select(optionNutritionColumns)
          .not('modifier_option_id', 'is', null)
          .order('id')
          .range(from, to),
      ),
      fetchAllPages((from, to) =>
        supabase
          .from('modifier_option_rules')
          .select('option_id, other_option_id, rule_type')
          .order('option_id')
          .order('other_option_id')
          .order('rule_type')
          .range(from, to),
      ),
      fetchAllPriceHistory('menu_item_variant_id'),
      fetchAllPriceHistory('modifier_option_id'),
    ]);
  return variants.map((variant) =>
    assemble(variant, { buildNutrition, optionNutrition, rules, variantPrices, optionPrices }),
  );
}

/** Just the given sizes, for logging a saved meal again from current data. */
export async function fetchMenuItems(variantIds: string[]): Promise<LoadedMenuItem[]> {
  if (variantIds.length === 0) return [];
  const { data: variants, error } = await variantsQuery().in('id', variantIds);
  if (error) throw error;

  const configurationIds = variants.flatMap((v) => v.configurations.map((c) => c.id));
  const optionIds = variants.flatMap((v) => v.groups.flatMap((g) => g.options.map((o) => o.id)));
  const [buildNutrition, optionNutrition, rules, variantPrices, optionPrices] = await Promise.all([
    supabase
      .from('preferred_nutrition_profiles')
      .select(buildNutritionColumns)
      .in('menu_configuration_id', configurationIds)
      .eq('basis', 'per_serving'),
    supabase
      .from('preferred_nutrition_profiles')
      .select(optionNutritionColumns)
      .in('modifier_option_id', optionIds),
    supabase
      .from('modifier_option_rules')
      .select('option_id, other_option_id, rule_type')
      .in('option_id', optionIds),
    fetchPriceHistory('menu_item_variant_id', variantIds),
    fetchPriceHistory('modifier_option_id', optionIds),
  ]);
  if (buildNutrition.error) throw buildNutrition.error;
  if (optionNutrition.error) throw optionNutrition.error;
  if (rules.error) throw rules.error;

  const related: Related = {
    buildNutrition: buildNutrition.data,
    optionNutrition: optionNutrition.data,
    rules: rules.data,
    variantPrices,
    optionPrices,
  };
  return variants.map((variant) => assemble(variant, related));
}

function assemble(variant: VariantRow, related: Related): LoadedMenuItem {
  const optionIds = new Set(
    variant.groups.flatMap((group) => group.options.map((option) => option.id)),
  );
  const configurationIds = new Set(variant.configurations.map((c) => c.id));
  return {
    variantId: variant.id,
    name: variant.item.name,
    sizeLabel: variant.size_label,
    isDefaultSize: variant.is_default,
    vendorName: variant.item.vendor.name,
    vendorSlug: variant.item.vendor.slug,
    href: `/menu/${variant.item.vendor.slug}/${variant.item.slug}?size=${variant.slug}`,
    isSample: variant.item.is_sample || variant.item.vendor.is_sample,
    menu: {
      groups: toMenuGroups(
        variant.groups,
        related.optionNutrition.filter(
          (row) => row.modifier_option_id !== null && optionIds.has(row.modifier_option_id),
        ),
        related.optionPrices,
      ),
      anchors: toAnchors(
        variant.configurations,
        related.buildNutrition.filter(
          (row) =>
            row.menu_configuration_id !== null && configurationIds.has(row.menu_configuration_id),
        ),
      ),
      rules: toRules(related.rules.filter((rule) => optionIds.has(rule.option_id))),
      places: toPlaces(currentSightings(related.variantPrices.get(variant.id) ?? [])),
    },
  };
}
