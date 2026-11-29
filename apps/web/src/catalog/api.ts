import { useInfiniteQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { sortOptions, type CatalogFilters } from './filters';
import { toCatalogEntry, type CatalogEntry } from './types';

export const CATALOG_PAGE_SIZE = 24;

export interface CatalogPage {
  entries: CatalogEntry[];
  total: number;
  nextOffset: number | null;
}

/** Escapes the characters that ilike treats as wildcards. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export async function fetchCatalogPage(
  filters: CatalogFilters,
  offset: number,
): Promise<CatalogPage> {
  const sort = sortOptions[filters.sort];

  let query = supabase.from('catalog_entries').select('*', { count: 'exact' });

  if (filters.q) query = query.ilike('search_text', `%${escapeLike(filters.q.toLowerCase())}%`);
  if (filters.kind) query = query.eq('kind', filters.kind);
  if (filters.vendor) query = query.eq('vendor_slug', filters.vendor);
  if (filters.category) query = query.eq('category_slug', filters.category);
  if (filters.maxPrice !== undefined)
    query = query.lte('price_per_serving_cents', filters.maxPrice);
  if (filters.maxKcal !== undefined) query = query.lte('energy_kcal', filters.maxKcal);
  if (filters.minProtein !== undefined) query = query.gte('protein_g', filters.minProtein);

  const { data, count, error } = await query
    .order(sort.column, { ascending: sort.ascending, nullsFirst: false })
    .order('name', { ascending: true })
    .order('entry_id', { ascending: true })
    .range(offset, offset + CATALOG_PAGE_SIZE - 1);

  if (error) throw error;

  const entries = data.map(toCatalogEntry).filter((entry): entry is CatalogEntry => entry !== null);
  const total = count ?? entries.length;
  const nextOffset = offset + CATALOG_PAGE_SIZE < total ? offset + CATALOG_PAGE_SIZE : null;
  return { entries, total, nextOffset };
}

export function useCatalog(filters: CatalogFilters) {
  return useInfiniteQuery({
    queryKey: ['catalog', filters],
    queryFn: ({ pageParam }) => fetchCatalogPage(filters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset,
  });
}
