import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export interface FeaturedMeal {
  itemName: string;
  vendorName: string;
  sizeLabel: string;
  isSample: boolean;
  energyKcal: number | null;
  proteinG: number | null;
  priceCents: number | null;
  priceSeenAt: string | null;
}

async function fetchFeaturedMeal(): Promise<FeaturedMeal | null> {
  const { data: configuration, error } = await supabase
    .from('menu_configurations')
    .select(
      'id, variant:menu_item_variants!inner(id, size_label, item:menu_items!inner(name, is_sample, vendor:vendors!inner(name, is_sample)))',
    )
    .eq('is_standard', true)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!configuration) return null;

  const { variant } = configuration;

  const [nutrition, price] = await Promise.all([
    supabase
      .from('preferred_nutrition_profiles')
      .select('energy_kcal, protein_g')
      .eq('menu_configuration_id', configuration.id)
      .eq('basis', 'per_serving')
      .maybeSingle(),
    supabase
      .from('current_prices')
      .select('price_cents, last_seen_at')
      .eq('menu_item_variant_id', variant.id)
      .order('last_seen_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (nutrition.error) throw nutrition.error;
  if (price.error) throw price.error;

  return {
    itemName: variant.item.name,
    vendorName: variant.item.vendor.name,
    sizeLabel: variant.size_label,
    isSample: variant.item.is_sample || variant.item.vendor.is_sample,
    energyKcal: nutrition.data?.energy_kcal ?? null,
    proteinG: nutrition.data?.protein_g ?? null,
    priceCents: price.data?.price_cents ?? null,
    priceSeenAt: price.data?.last_seen_at ?? null,
  };
}

export function useFeaturedMeal() {
  return useQuery({ queryKey: ['featured-meal'], queryFn: fetchFeaturedMeal });
}
