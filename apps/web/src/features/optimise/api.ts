import { useQuery } from '@tanstack/react-query';
import {
  menuConfigurationsSelect,
  menuGroupsSelect,
  toAnchors,
  toMenuGroups,
  toPlaces,
  toRules,
  type MenuStructure,
} from '@/catalog/menu';
import { nutrientColumnList } from '@/catalog/nutrition';
import { currentSightings } from '@/catalog/prices';
import { fetchAllPriceHistory } from '@/catalog/provenance';
import { fetchAllPages } from '@/lib/paging';
import { supabase } from '@/lib/supabase';

/** One size of one menu item, ready for the optimiser. */
export interface OptimisableItem {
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

/**
 * Every active menu item size with what the calculator needs. A handful of
 * bulk reads rather than one request per item: the whole menu catalogue is
 * a few thousand rows.
 */
async function fetchOptimisableItems(): Promise<OptimisableItem[]> {
  const [variants, buildNutrition, optionNutrition, rules, variantPrices, optionPrices] =
    await Promise.all([
      fetchAllPages((from, to) =>
        supabase
          .from('menu_item_variants')
          .select(variantSelect)
          .eq('status', 'active')
          .eq('item.status', 'active')
          .order('id')
          .range(from, to),
      ),
      fetchAllPages((from, to) =>
        supabase
          .from('preferred_nutrition_profiles')
          .select(`${nutrientColumnList}, menu_configuration_id, basis, verification_status`)
          .not('menu_configuration_id', 'is', null)
          .eq('basis', 'per_serving')
          .order('id')
          .range(from, to),
      ),
      fetchAllPages((from, to) =>
        supabase
          .from('preferred_nutrition_profiles')
          .select(`${nutrientColumnList}, modifier_option_id, verification_status`)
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

  const optionIdsOf = (variant: (typeof variants)[number]) =>
    new Set(variant.groups.flatMap((group) => group.options.map((option) => option.id)));

  return variants.map((variant) => {
    const optionIds = optionIdsOf(variant);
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
          optionNutrition.filter(
            (row) => row.modifier_option_id && optionIds.has(row.modifier_option_id),
          ),
          optionPrices,
        ),
        anchors: toAnchors(
          variant.configurations,
          buildNutrition.filter(
            (row) => row.menu_configuration_id && configurationIds.has(row.menu_configuration_id),
          ),
        ),
        rules: toRules(rules.filter((rule) => optionIds.has(rule.option_id))),
        places: toPlaces(currentSightings(variantPrices.get(variant.id) ?? [])),
      },
    };
  });
}

export function useOptimisableItems() {
  return useQuery({
    queryKey: ['optimisable-items'],
    queryFn: fetchOptimisableItems,
    // Menus change monthly at most; don't refetch while someone is adjusting a goal.
    staleTime: 10 * 60 * 1000,
  });
}
