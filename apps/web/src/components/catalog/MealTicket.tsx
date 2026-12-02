import { proteinPerDollar } from '@metrimunch/core';
import { SampleBadge } from '@/components/data/SampleBadge';
import { formatCents, formatNumber } from '@/lib/format';

/** The figures a ticket shows. Any of them may be unknown. */
export interface TicketFigures {
  itemName: string;
  vendorName: string;
  sizeLabel: string | null;
  isSample: boolean;
  energyKcal: number | null;
  proteinG: number | null;
  priceCents: number | null;
}

/** The value line under the figures. Defaults to protein per dollar. */
export interface TicketHighlight {
  label: string;
  value: string | null;
}

/**
 * A meal summarised like a shelf ticket: the four numbers that decide whether
 * it's worth buying, big enough to read at arm's length.
 */
interface MealTicketProps {
  meal: TicketFigures;
  /** Hide the name row, for pages that already show it as their heading. */
  compact?: boolean;
  highlight?: TicketHighlight;
}

function proteinPerDollarHighlight(meal: TicketFigures): TicketHighlight {
  const value = proteinPerDollar(meal.proteinG, meal.priceCents);
  return {
    label: 'Protein per dollar',
    value: value === null ? null : `${formatNumber(value, 1)} g`,
  };
}

export function MealTicket({
  meal,
  compact = false,
  highlight = proteinPerDollarHighlight(meal),
}: MealTicketProps) {
  return (
    // Figures scale with the ticket, not the window: in a desktop sidebar it's narrow.
    <article className="@container relative overflow-hidden rounded-card bg-surface shadow-raised">
      {compact ? null : (
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            <p className="text-sm text-ink-muted">{meal.vendorName}</p>
            <h2 className="truncate text-xl font-bold tracking-tight">
              {meal.itemName}{' '}
              {meal.sizeLabel ? (
                <span className="font-medium text-ink-muted">{meal.sizeLabel}</span>
              ) : null}
            </h2>
          </div>
          {meal.isSample ? <SampleBadge /> : null}
        </div>
      )}

      <dl
        className={`grid grid-cols-3 ${compact ? '' : 'mt-5 border-t border-dashed border-line'}`}
      >
        <Figure label="Energy" unit="kcal" value={meal.energyKcal} tone="text-energy" />
        <Figure label="Protein" unit="g" value={meal.proteinG} tone="text-protein" />
        <div className="border-l border-dashed border-line px-3.5 py-4 @sm:px-5">
          <dt className="text-sm text-ink-muted">Price</dt>
          <dd className="figures mt-1 text-[clamp(1.25rem,7cqi,1.85rem)] leading-none font-extrabold tracking-[-0.03em]">
            {meal.priceCents === null ? '—' : formatCents(meal.priceCents)}
          </dd>
        </div>
      </dl>

      <div className="flex items-baseline justify-between gap-3 bg-ink px-5 py-3 text-paper">
        <span className="text-sm">{highlight.label}</span>
        <span className="figures text-lg font-extrabold">{highlight.value ?? 'Not available'}</span>
      </div>
    </article>
  );
}

interface FigureProps {
  label: string;
  unit: string;
  value: number | null;
  tone: string;
}

function Figure({ label, unit, value, tone }: FigureProps) {
  return (
    <div className="px-3.5 py-4 @sm:px-5 [&+&]:border-l [&+&]:border-dashed [&+&]:border-line">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd
        className={`figures mt-1 text-[clamp(1.25rem,7cqi,1.85rem)] leading-none font-extrabold tracking-[-0.03em] ${tone}`}
      >
        {value === null ? (
          <span className="text-ink-muted" title="Not published by the source">
            —
          </span>
        ) : (
          <>
            {/* Small values keep a decimal so they agree with the nutrition table. */}
            {formatNumber(value, value < 10 ? 1 : 0)}
            <span className="ml-0.5 text-sm font-semibold tracking-normal text-ink-muted">
              {unit}
            </span>
          </>
        )}
      </dd>
    </div>
  );
}
