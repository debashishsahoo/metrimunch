import { Link } from 'react-router';
import { usePrefetch } from '@/app/prefetch';
import type { CatalogEntry } from '@/catalog/types';
import { SampleBadge } from '@/components/data/SampleBadge';
import { formatCents, formatNumber, formatQuantity } from '@/lib/format';
import { KindGlyph } from './KindGlyph';

/**
 * One item in a list. Everything needed to judge it at a glance is on the
 * card: what it is, how much, energy, protein, price, and one value figure.
 */
export function EntryCard({ entry }: { entry: CatalogEntry }) {
  const serving =
    entry.servingQuantity !== null && entry.servingUnit !== null
      ? formatQuantity(entry.servingQuantity, entry.servingUnit)
      : null;
  const isMultiServe =
    entry.priceCents !== null &&
    entry.pricePerServingCents !== null &&
    entry.priceCents !== entry.pricePerServingCents;

  const prefetch = usePrefetch(entry.href);
  return (
    <Link
      to={entry.href}
      {...prefetch}
      className="group block rounded-card bg-surface p-4 shadow-raised transition-shadow hover:ring-2 hover:ring-line"
    >
      <div className="flex gap-3">
        <KindGlyph kind={entry.kind} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="line-clamp-2 text-base leading-snug font-bold tracking-tight group-hover:text-beetroot">
                {entry.name}
              </h3>
              <p className="truncate text-sm text-ink-muted">
                {[entry.makerName, entry.detail].filter(Boolean).join(', ')}
              </p>
            </div>
            <Price entry={entry} isMultiServe={isMultiServe} />
          </div>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-dashed border-line pt-3 text-sm">
        <Stat
          label="Energy"
          value={entry.energyKcal === null ? null : `${formatNumber(entry.energyKcal)} kcal`}
          tone="text-energy"
        />
        <Stat
          label="Protein"
          value={entry.proteinG === null ? null : `${formatNumber(entry.proteinG, 1)} g`}
          tone="text-protein"
        />
        {entry.kind === 'alcohol' ? (
          <Stat
            label="Standard drinks"
            value={entry.standardDrinks === null ? null : formatNumber(entry.standardDrinks, 1)}
          />
        ) : (
          <Stat
            label="Protein per $"
            value={
              entry.proteinPerDollar === null
                ? null
                : `${formatNumber(entry.proteinPerDollar, 1)} g`
            }
          />
        )}
      </dl>

      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-ink-muted">
        <span>{serving ? `Figures per ${serving} serve` : 'Serving size not published'}</span>
        {entry.isSample ? <SampleBadge /> : null}
      </div>
    </Link>
  );
}

function Price({ entry, isMultiServe }: { entry: CatalogEntry; isMultiServe: boolean }) {
  if (entry.pricePerServingCents === null || entry.priceCents === null) {
    return <p className="shrink-0 text-sm text-ink-muted">No price yet</p>;
  }
  return (
    <div className="shrink-0 text-right">
      <p className="figures text-lg leading-tight font-extrabold">
        {formatCents(Math.round(entry.pricePerServingCents))}
      </p>
      {isMultiServe ? <p className="text-xs text-ink-muted">per serve</p> : null}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string | null; tone?: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-xs text-ink-muted">{label}</dt>
      <dd
        className={`figures mt-0.5 font-bold ${value === null ? 'text-ink-muted' : (tone ?? '')}`}
      >
        {value ?? '—'}
      </dd>
    </div>
  );
}
