import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Comparable } from '@metrimunch/core';
import { toNutrients } from '@/catalog/nutrition';
import { toCatalogEntry, type CatalogEntry } from '@/catalog/types';
import { supabase } from '@/lib/supabase';

export interface ComparedItem {
  entry: CatalogEntry;
  comparable: Comparable;
}

async function fetchCompared(ids: string[]): Promise<ComparedItem[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from('catalog_entries').select('*').in('entry_id', ids);
  if (error) throw error;

  const items = data.flatMap((row): ComparedItem[] => {
    const entry = toCatalogEntry(row);
    if (!entry) return [];
    return [
      {
        entry,
        comparable: {
          perServing: toNutrients(row),
          servingQuantity: row.serving_quantity,
          servingUnit: row.serving_unit,
          pricePerServingCents: row.price_per_serving_cents,
        },
      },
    ];
  });
  // Keep the order people added them in.
  return ids.flatMap((id) => items.filter((item) => item.entry.id === id));
}

export function useComparedItems(ids: string[]) {
  return useQuery({
    queryKey: ['compare', ids],
    queryFn: () => fetchCompared(ids),
    // Removing an item shouldn't blank the table while the smaller list loads.
    placeholderData: keepPreviousData,
  });
}
