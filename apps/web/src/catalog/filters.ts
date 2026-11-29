import { z } from 'zod';

/**
 * Browse filters live in the URL so a filtered view can be shared, bookmarked
 * and restored with the back button. Everything is validated on the way in;
 * an invalid parameter is dropped rather than breaking the page.
 */

export const catalogKinds = ['restaurant', 'grocery', 'alcohol'] as const;
export type CatalogKind = (typeof catalogKinds)[number];

export const sortOptions = {
  protein_per_dollar: {
    label: 'Most protein per dollar',
    column: 'protein_per_dollar',
    ascending: false,
  },
  protein: { label: 'Most protein', column: 'protein_g', ascending: false },
  kcal: { label: 'Fewest calories', column: 'energy_kcal', ascending: true },
  price: { label: 'Lowest price', column: 'price_per_serving_cents', ascending: true },
  cost_per_protein: {
    label: 'Cheapest protein',
    column: 'cost_per_10g_protein_cents',
    ascending: true,
  },
} as const;

export type SortKey = keyof typeof sortOptions;
const sortKeys = Object.keys(sortOptions) as [SortKey, ...SortKey[]];

const positive = z.coerce.number().positive().max(100_000);
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export const filtersSchema = z.object({
  q: z.string().trim().max(80).optional(),
  kind: z.enum(catalogKinds).optional(),
  vendor: slug.optional(),
  category: slug.optional(),
  maxPrice: positive.optional(),
  maxKcal: positive.optional(),
  minProtein: positive.optional(),
  sort: z.enum(sortKeys).default('protein_per_dollar'),
});

export type CatalogFilters = z.infer<typeof filtersSchema>;

const filterKeys = Object.keys(filtersSchema.shape) as (keyof CatalogFilters)[];

/** Reads filters from the URL, keeping each valid parameter and ignoring the rest. */
export function readFilters(params: URLSearchParams): CatalogFilters {
  const candidate: Record<string, unknown> = {};
  for (const key of filterKeys) {
    const raw = params.get(key);
    if (raw === null || raw === '') continue;
    const field = filtersSchema.shape[key].safeParse(raw);
    if (field.success) candidate[key] = field.data;
  }
  return filtersSchema.parse(candidate);
}

/** Writes filters back to URL parameters, leaving defaults out to keep links short. */
export function writeFilters(filters: Partial<CatalogFilters>): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of filterKeys) {
    const value = filters[key];
    if (value === undefined || value === '') continue;
    if (key === 'sort' && value === 'protein_per_dollar') continue;
    params.set(key, String(value));
  }
  return params;
}

/** How many narrowing filters are active, for the "Filters (2)" button. */
export function activeFilterCount(filters: CatalogFilters): number {
  return [
    filters.vendor,
    filters.category,
    filters.maxPrice,
    filters.maxKcal,
    filters.minProtein,
  ].filter((value) => value !== undefined).length;
}
