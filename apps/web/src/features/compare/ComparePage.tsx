import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Scale, X } from 'lucide-react';
import {
  basisLabels,
  comparabilityNote,
  onBasis,
  type ComparisonBasis,
  type NutrientKey,
} from '@metrimunch/core';
import { useCompareList } from '@/catalog/compareList';
import { DetailError } from '@/components/catalog/DetailStates';
import { buttonStyles } from '@/components/ui/buttonStyles';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { cn } from '@/lib/cn';
import { formatCents, formatNumber, formatQuantity } from '@/lib/format';
import { useComparedItems, type ComparedItem } from './api';

const rows: { key: NutrientKey; label: string; unit: string; digits: number }[] = [
  { key: 'energyKcal', label: 'Energy', unit: 'kcal', digits: 0 },
  { key: 'energyKj', label: 'Energy', unit: 'kJ', digits: 0 },
  { key: 'proteinG', label: 'Protein', unit: 'g', digits: 1 },
  { key: 'fatTotalG', label: 'Fat, total', unit: 'g', digits: 1 },
  { key: 'fatSaturatedG', label: 'Saturated fat', unit: 'g', digits: 1 },
  { key: 'carbohydrateG', label: 'Carbohydrate', unit: 'g', digits: 1 },
  { key: 'sugarsG', label: 'Sugars', unit: 'g', digits: 1 },
  { key: 'fibreG', label: 'Dietary fibre', unit: 'g', digits: 1 },
  { key: 'sodiumMg', label: 'Sodium', unit: 'mg', digits: 0 },
];

const bases: ComparisonBasis[] = ['per_serving', 'per_100', 'per_dollar'];

export function ComparePage() {
  const { ids, remove, clear, keepOnly } = useCompareList();
  const compared = useComparedItems(ids);
  const [basis, setBasis] = useState<ComparisonBasis>('per_serving');

  // Something saved earlier may have left the catalog since; stop counting it.
  const found = compared.isPlaceholderData ? undefined : compared.data;
  useEffect(() => {
    if (found) keepOnly(found.map((item) => item.entry.id));
  }, [found, keepOnly]);

  if (ids.length === 0) {
    return (
      <>
        <PageHeader title="Compare" />
        <EmptyState
          icon={Scale}
          title="Nothing to compare yet"
          action={
            <Link to="/explore" className={buttonStyles({ variant: 'secondary' })}>
              Find something to compare
            </Link>
          }
        >
          Open a meal, product or drink and choose Compare. You can line up to four side by side.
        </EmptyState>
      </>
    );
  }
  if (compared.isError) {
    return (
      <>
        <DetailError
          onRetry={() => {
            void compared.refetch();
          }}
        />
        <button
          type="button"
          onClick={clear}
          className="mx-auto mt-4 block text-sm font-semibold text-beetroot hover:underline"
        >
          Clear the comparison
        </button>
      </>
    );
  }

  // While a removal refetches, the previous rows are still showing; hide the removed one.
  const items = (compared.data ?? []).filter((item) => ids.includes(item.entry.id));
  const note = comparabilityNote(
    items.map((item) => item.comparable),
    basis,
  );

  return (
    <>
      <PageHeader title="Compare">
        Standard builds and packs, side by side. Choose what to compare them on.
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Compare on"
          className="grid w-full grid-cols-3 rounded-control bg-sunken p-1 sm:w-auto"
        >
          {bases.map((candidate) => (
            <button
              key={candidate}
              type="button"
              aria-pressed={basis === candidate}
              onClick={() => {
                setBasis(candidate);
              }}
              className={cn(
                'min-h-10 rounded-[0.65rem] px-2 py-1 text-sm font-semibold leading-tight sm:px-3',
                basis === candidate ? 'bg-surface shadow-raised' : 'text-ink-muted',
              )}
            >
              {basisLabels[candidate]}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={clear}
          className="text-sm font-semibold text-beetroot hover:underline"
        >
          Clear all
        </button>
      </div>

      {note ? <p className="mb-4 text-sm font-medium text-trust-estimated">{note}</p> : null}

      {compared.isPending ? (
        <div
          role="status"
          aria-label="Loading comparison"
          className="h-80 animate-pulse rounded-card bg-sunken"
        />
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="figures w-full min-w-[34rem] border-separate border-spacing-0 rounded-card bg-surface text-sm shadow-raised">
            <caption className="sr-only">
              Nutrition compared {basisLabels[basis].toLowerCase()}
            </caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 w-32 rounded-tl-card bg-surface p-3 text-left align-bottom"
                >
                  <span className="sr-only">Nutrient</span>
                </th>
                {items.map((item) => (
                  <ItemHeading
                    key={item.entry.id}
                    item={item}
                    onRemove={() => {
                      remove(item.entry.id);
                    }}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 border-t border-line bg-surface p-3 text-left font-medium"
                  >
                    {row.label} <span className="text-ink-muted">({row.unit})</span>
                  </th>
                  {items.map((item) => {
                    const value = onBasis(item.comparable, basis)?.[row.key] ?? null;
                    return (
                      <td key={item.entry.id} className="border-t border-line p-3 text-right">
                        {value === null ? (
                          <span className="text-ink-muted" title="Not available on this basis">
                            —
                          </span>
                        ) : (
                          formatNumber(value, row.digits)
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <th
                  scope="row"
                  className="sticky left-0 z-10 rounded-bl-card border-t border-line bg-surface p-3 text-left font-medium"
                >
                  Price per serve
                </th>
                {items.map((item) => (
                  <td key={item.entry.id} className="border-t border-line p-3 text-right">
                    {item.entry.pricePerServingCents === null
                      ? '—'
                      : formatCents(Math.round(item.entry.pricePerServingCents))}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-sm text-ink-muted">
        A dash means the figure isn’t published, or can’t be worked out on this basis (for example,
        per 100 g for something sold by the piece, or per dollar without a price).
      </p>
    </>
  );
}

function ItemHeading({ item, onRemove }: { item: ComparedItem; onRemove: () => void }) {
  const { entry } = item;
  return (
    <th scope="col" className="min-w-36 p-3 text-left align-top font-normal">
      <div className="flex items-start justify-between gap-2">
        <Link to={entry.href} className="font-bold leading-snug hover:text-beetroot">
          {entry.name}
        </Link>
        <button
          type="button"
          aria-label={`Remove ${entry.name} from comparison`}
          onClick={onRemove}
          className="grid size-8 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-sunken"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <p className="text-xs text-ink-muted">
        {entry.makerName}
        {entry.servingQuantity !== null && entry.servingUnit !== null
          ? `, ${formatQuantity(entry.servingQuantity, entry.servingUnit)} serve`
          : ''}
      </p>
    </th>
  );
}
