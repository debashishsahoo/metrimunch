import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { CatalogKind } from './filters';

export interface Facet {
  value: string;
  label: string;
  kind: CatalogKind;
}

export interface CatalogFacets {
  vendors: Facet[];
  categories: Facet[];
}

async function fetchFacets(): Promise<CatalogFacets> {
  const { data, error } = await supabase.from('catalog_facets').select('facet, value, label, kind');
  if (error) throw error;

  const facets: CatalogFacets = { vendors: [], categories: [] };
  for (const row of data) {
    if (!row.value || !row.label || !row.kind) continue;
    const facet = { value: row.value, label: row.label, kind: row.kind };
    if (row.facet === 'vendor') facets.vendors.push(facet);
    else if (row.facet === 'category') facets.categories.push(facet);
  }
  const byLabel = (a: Facet, b: Facet) => a.label.localeCompare(b.label);
  facets.vendors.sort(byLabel);
  facets.categories.sort(byLabel);
  return facets;
}

export function useCatalogFacets() {
  return useQuery({
    queryKey: ['catalog-facets'],
    queryFn: fetchFacets,
    staleTime: 30 * 60 * 1000,
  });
}
