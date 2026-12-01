import { KJ_PER_KCAL, progress, type DayTotals, type PartialSum } from '@metrimunch/core';
import type { Targets } from '@/diary/model';
import { cn } from '@/lib/cn';
import { formatCents, formatNumber } from '@/lib/format';

interface Row {
  label: string;
  sum: PartialSum;
  target: number | null;
  format: (value: number) => string;
  tone: string;
  /** For limits like sodium, going over is the thing to notice. */
  isLimit?: boolean;
}

/** The day's totals against its targets. */
export function DaySummary({ totals, targets }: { totals: DayTotals; targets: Targets | null }) {
  const n = totals.nutrients;
  const kcalTarget = targets?.energyKj ? targets.energyKj / KJ_PER_KCAL : null;
  const rows: Row[] = [
    {
      label: 'Energy',
      sum: n.energyKcal,
      target: kcalTarget,
      format: (v) => `${formatNumber(v)} kcal`,
      tone: 'bg-energy',
    },
    {
      label: 'Protein',
      sum: n.proteinG,
      target: targets?.proteinG ?? null,
      format: (v) => `${formatNumber(v)} g`,
      tone: 'bg-protein',
    },
    {
      label: 'Carbohydrate',
      sum: n.carbohydrateG,
      target: targets?.carbohydrateG ?? null,
      format: (v) => `${formatNumber(v)} g`,
      tone: 'bg-carbs',
    },
    {
      label: 'Fat',
      sum: n.fatTotalG,
      target: targets?.fatTotalG ?? null,
      format: (v) => `${formatNumber(v)} g`,
      tone: 'bg-fat',
    },
    {
      label: 'Fibre',
      sum: n.fibreG,
      target: targets?.fibreG ?? null,
      format: (v) => `${formatNumber(v)} g`,
      tone: 'bg-protein',
    },
    {
      label: 'Sodium',
      sum: n.sodiumMg,
      target: targets?.sodiumMg ?? null,
      format: (v) => `${formatNumber(v)} mg`,
      tone: 'bg-ink-muted',
      isLimit: true,
    },
    {
      label: 'Spent',
      sum: totals.priceCents,
      target: targets?.budgetCents ?? null,
      format: (v) => formatCents(Math.round(v)),
      tone: 'bg-ink-muted',
      isLimit: true,
    },
  ];
  const hasGaps = rows.some((row) => row.sum.missing > 0) && totals.entries > 0;

  return (
    <section aria-label="Day totals" className="rounded-card bg-surface p-5 shadow-raised">
      <dl className="figures grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-1">
        {rows.map((row) => (
          <SummaryRow key={row.label} row={row} />
        ))}
        {totals.standardDrinks > 0 ? (
          <div className="flex justify-between text-sm">
            <dt className="font-medium">Standard drinks</dt>
            <dd className="font-semibold">{formatNumber(totals.standardDrinks, 1)}</dd>
          </div>
        ) : null}
      </dl>
      {hasGaps ? (
        <p className="mt-4 text-sm text-ink-muted">
          “At least” means something you logged doesn’t publish that figure, so the real total is
          higher.
        </p>
      ) : null}
    </section>
  );
}

function SummaryRow({ row }: { row: Row }) {
  const share = progress(row.sum.value, row.target);
  const over = share !== null && share > 1;
  // dt and dd sit directly in the div, as a description list expects; the
  // meter is a second dd for the same term.
  return (
    <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 text-sm">
      <dt className="font-medium">{row.label}</dt>
      <dd className="text-right">
        <span className="font-semibold">
          {row.sum.missing > 0 ? 'at least ' : ''}
          {row.format(row.sum.value)}
        </span>
        {row.target !== null ? (
          <span className="text-ink-muted"> of {row.format(row.target)}</span>
        ) : null}
      </dd>
      {share !== null ? (
        <dd className="col-span-2 mt-1.5">
          <div
            role="meter"
            aria-label={`${row.label} against target`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.min(share, 1) * 100)}
            className="h-2 overflow-hidden rounded-full bg-sunken"
          >
            <div
              className={cn('h-full rounded-full', over && row.isLimit ? 'bg-beetroot' : row.tone)}
              style={{ width: `${String(Math.min(share, 1) * 100)}%` }}
            />
          </div>
        </dd>
      ) : null}
    </div>
  );
}
