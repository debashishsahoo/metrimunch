import { SearchX } from 'lucide-react';
import { useCatalog } from '@/catalog/api';
import type { CatalogFilters } from '@/catalog/filters';
import { EntryCard } from './EntryCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

interface CatalogResultsProps {
  filters: CatalogFilters;
  onClearFilters: () => void;
}

export function CatalogResults({ filters, onClearFilters }: CatalogResultsProps) {
  const catalog = useCatalog(filters);

  if (catalog.isPending) {
    return (
      <div
        role="status"
        aria-label="Loading results"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-40 animate-pulse rounded-card bg-sunken" />
        ))}
      </div>
    );
  }

  if (catalog.isError) {
    return (
      <div role="alert" className="rounded-card border border-line bg-surface p-6">
        <p className="font-semibold">Results couldn’t load.</p>
        <p className="mt-1 text-ink-muted">Check your connection, then try again.</p>
        <Button
          variant="secondary"
          className="mt-4"
          onClick={() => {
            void catalog.refetch();
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  const entries = catalog.data.pages.flatMap((page) => page.entries);
  const total = catalog.data.pages[0]?.total ?? 0;

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={SearchX}
        title={filters.q ? `Nothing matches “${filters.q}”` : 'Nothing matches these filters'}
        action={
          <Button variant="secondary" onClick={onClearFilters}>
            Clear search and filters
          </Button>
        }
      >
        Try a broader search, or loosen the price, energy or protein limits.
      </EmptyState>
    );
  }

  return (
    <section aria-label="Results">
      {/* A heading, so result cards (h3) sit under it in the outline. */}
      <h2 className="mb-3 text-sm font-normal text-ink-muted" aria-live="polite">
        {total === 1 ? '1 result' : `${String(total)} results`}
      </h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {entries.map((entry) => (
          <li key={entry.id}>
            <EntryCard entry={entry} />
          </li>
        ))}
      </ul>
      {catalog.hasNextPage ? (
        <div className="mt-6 flex justify-center">
          <Button
            variant="secondary"
            disabled={catalog.isFetchingNextPage}
            onClick={() => {
              void catalog.fetchNextPage();
            }}
          >
            {catalog.isFetchingNextPage ? 'Loading…' : 'Show more'}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
