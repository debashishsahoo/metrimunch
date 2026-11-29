import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { activeFilterCount } from '@/catalog/filters';
import { PageHeader } from '@/components/ui/PageHeader';
import { CatalogResults } from '@/components/catalog/CatalogResults';
import { FilterSheet } from './FilterSheet';
import { KindTabs } from './KindTabs';
import { QuickFilters } from './QuickFilters';
import { SearchField } from './SearchField';
import { SortSelect } from './SortSelect';
import { useFilterParams } from './useFilterParams';

export function ExplorePage() {
  const { filters, update, clear } = useFilterParams();
  const [isFilterSheetOpen, setFilterSheetOpen] = useState(false);
  const [params] = useSearchParams();

  return (
    <>
      <PageHeader title="Explore">
        Restaurant meals, groceries and drinks, compared on the same terms.
      </PageHeader>

      <div className="space-y-3">
        <SearchField
          value={filters.q ?? ''}
          autoFocus={params.get('focus') === 'search'}
          onSearch={(q) => {
            update({ q: q === '' ? undefined : q });
          }}
        />
        <KindTabs
          value={filters.kind}
          onChange={(kind) => {
            // A restaurant filter makes no sense once you switch to groceries.
            update({
              kind,
              vendor: kind === 'restaurant' ? filters.vendor : undefined,
              category: undefined,
            });
          }}
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <QuickFilters
            filters={filters}
            activeCount={activeFilterCount(filters)}
            onChange={update}
            onOpenFilters={() => {
              setFilterSheetOpen(true);
            }}
          />
          <SortSelect
            value={filters.sort}
            onChange={(sort) => {
              update({ sort });
            }}
          />
        </div>
      </div>

      <div className="mt-6">
        <CatalogResults filters={filters} onClearFilters={clear} />
      </div>

      <FilterSheet
        open={isFilterSheetOpen}
        filters={filters}
        onApply={update}
        onClose={() => {
          setFilterSheetOpen(false);
        }}
      />
    </>
  );
}
