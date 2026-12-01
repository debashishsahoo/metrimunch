import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { readFilters, writeFilters, type CatalogFilters } from '@/catalog/filters';

/** Filters backed by the URL. Updates replace the history entry so typing doesn't flood the back button. */
export function useFilterParams() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => readFilters(params), [params]);

  const update = useCallback(
    (changes: Partial<CatalogFilters>) => {
      setParams(writeFilters({ ...filters, ...changes }), { replace: true });
    },
    [filters, setParams],
  );

  const clear = useCallback(() => {
    setParams(writeFilters({ sort: filters.sort }), { replace: true });
  }, [filters.sort, setParams]);

  return { filters, update, clear };
}
