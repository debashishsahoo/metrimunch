import { queryOptions, useQuery } from '@tanstack/react-query';
import { toCatalogEntry, type CatalogEntry } from '@/catalog/types';
import { fetchAllPages } from '@/lib/paging';
import { supabase } from '@/lib/supabase';

export interface Restaurant {
  slug: string;
  name: string;
  itemCount: number;
  /** The store most of its prices come from, if any are recorded. */
  priceLocationName: string | null;
  pricedItemCount: number;
}

export interface MenuSection {
  slug: string;
  name: string;
  entries: CatalogEntry[];
}

export interface RestaurantMenu {
  slug: string;
  name: string;
  sections: MenuSection[];
  priceLocationName: string | null;
  pricesSeenAt: string | null;
}

/** "Subway 339 Swanston St" -> "339 Swanston St": the chain is already named where it's shown. */
export function storeName(chain: string, location: string): string {
  return location.startsWith(`${chain} `) ? location.slice(chain.length + 1) : location;
}

/** The value that appears most often, or null for an empty list. */
function mostCommon(values: (string | null)[]): string | null {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (value !== null) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  let best: string | null = null;
  for (const [value, count] of counts) {
    if (best === null || count > (counts.get(best) ?? 0)) best = value;
  }
  return best;
}

async function fetchRestaurants(): Promise<Restaurant[]> {
  const [vendors, entries] = await Promise.all([
    supabase
      .from('vendors')
      .select('slug, name')
      .eq('vendor_type', 'restaurant_chain')
      .eq('is_sample', false)
      .order('name'),
    fetchAllPages((from, to) =>
      supabase
        .from('catalog_entries')
        .select('vendor_slug, price_location_name, price_cents')
        .eq('kind', 'restaurant')
        .eq('is_sample', false)
        .range(from, to),
    ),
  ]);
  if (vendors.error) throw vendors.error;

  return vendors.data
    .map((vendor) => {
      const own = entries.filter((entry) => entry.vendor_slug === vendor.slug);
      return {
        slug: vendor.slug,
        name: vendor.name,
        itemCount: own.length,
        priceLocationName: mostCommon(own.map((entry) => entry.price_location_name)),
        pricedItemCount: own.filter((entry) => entry.price_cents !== null).length,
      };
    })
    .filter((restaurant) => restaurant.itemCount > 0);
}

export function useRestaurants() {
  return useQuery({ queryKey: ['restaurants'], queryFn: fetchRestaurants });
}

async function fetchRestaurantMenu(vendorSlug: string): Promise<RestaurantMenu | null> {
  const vendor = await supabase
    .from('vendors')
    .select('id, slug, name')
    .eq('slug', vendorSlug)
    .eq('vendor_type', 'restaurant_chain')
    .maybeSingle();
  if (vendor.error) throw vendor.error;
  if (!vendor.data) return null;

  const [categories, rows] = await Promise.all([
    supabase
      .from('menu_categories')
      .select('slug, name, sort_order')
      .eq('vendor_id', vendor.data.id)
      .order('sort_order'),
    fetchAllPages((from, to) =>
      supabase
        .from('catalog_entries')
        .select('*')
        .eq('kind', 'restaurant')
        .eq('vendor_slug', vendorSlug)
        .order('name')
        .range(from, to),
    ),
  ]);
  if (categories.error) throw categories.error;

  const bySlug = new Map<string, CatalogEntry[]>();
  for (const row of rows) {
    const entry = toCatalogEntry(row);
    if (!entry) continue;
    const key = row.category_slug ?? 'other';
    bySlug.set(key, [...(bySlug.get(key) ?? []), entry]);
  }

  const sections: MenuSection[] = categories.data
    .filter((category) => bySlug.has(category.slug))
    .map((category) => ({
      slug: category.slug,
      name: category.name,
      entries: bySlug.get(category.slug) ?? [],
    }));
  const uncategorised = bySlug.get('other');
  if (uncategorised) sections.push({ slug: 'other', name: 'Other', entries: uncategorised });

  const seen = rows.flatMap((row) => (row.price_seen_at ? [row.price_seen_at] : []));
  return {
    slug: vendor.data.slug,
    name: vendor.data.name,
    sections,
    priceLocationName: mostCommon(rows.map((row) => row.price_location_name)),
    pricesSeenAt: seen.sort().at(-1) ?? null,
  };
}

export function restaurantMenuQuery(vendorSlug: string) {
  return queryOptions({
    queryKey: ['restaurant-menu', vendorSlug],
    queryFn: () => fetchRestaurantMenu(vendorSlug),
  });
}

export function useRestaurantMenu(vendorSlug: string) {
  return useQuery(restaurantMenuQuery(vendorSlug));
}
