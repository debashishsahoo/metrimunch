import { proteinPerDollar } from '@metrimunch/core';
import { SampleBadge } from '@/components/data/SampleBadge';
import { formatCents, formatNumber } from '@/lib/format';
import type { FeaturedMeal } from './featuredMeal';

/**
 * A meal summarised like a shelf ticket: the four numbers that decide whether
 * it's worth buying, big enough to read at arm's length.
 */
export function MealTicket({ meal }: { meal: FeaturedMeal }) {
  const value = proteinPerDollar(meal.proteinG, meal.priceCents);

  return (
    <article className="relative overflow-hidden rounded-card bg-surface shadow-raised">
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">{meal.vendorName}</p>
          <h2 className="truncate text-xl font-bold tracking-tight">
            {meal.itemName} <span className="font-medium text-ink-muted">{meal.sizeLabel}</span>
          </h2>
        </div>
        {meal.isSample ? <SampleBadge /> : null}
      </div>

      <dl className="mt-5 grid grid-cols-3 border-t border-dashed border-line">
        <Figure label="Energy" unit="kcal" value={meal.energyKcal} tone="text-energy" />
        <Figure label="Protein" unit="g" value={meal.proteinG} tone="text-protein" />
        <div className="border-l border-dashed border-line px-3.5 py-4 sm:px-5">
          <dt className="text-sm text-ink-muted">Price</dt>
          <dd className="figures mt-1 text-[clamp(1.4rem,6.4vw,1.85rem)] leading-none font-extrabold tracking-[-0.03em]">
            {meal.priceCents === null ? '—' : formatCents(meal.priceCents)}
          </dd>
        </div>
      </dl>

      <div className="flex items-baseline justify-between gap-3 bg-ink px-5 py-3 text-paper">
        <span className="text-sm">Protein per dollar</span>
        <span className="figures text-lg font-extrabold">
          {value === null ? 'Not available' : `${formatNumber(value, 1)} g`}
        </span>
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
    <div className="px-3.5 py-4 sm:px-5 [&+&]:border-l [&+&]:border-dashed [&+&]:border-line">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd
        className={`figures mt-1 text-[clamp(1.4rem,6.4vw,1.85rem)] leading-none font-extrabold tracking-[-0.03em] ${tone}`}
      >
        {value === null ? '—' : formatNumber(value)}
        <span className="ml-0.5 text-sm font-semibold tracking-normal text-ink-muted">{unit}</span>
      </dd>
    </div>
  );
}
