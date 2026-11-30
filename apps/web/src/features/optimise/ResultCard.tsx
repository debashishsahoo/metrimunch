import { Link } from 'react-router';
import type { OptimisationObjective } from '@metrimunch/core';
import { orderParam } from '@/catalog/order';
import { MealTicket, type TicketHighlight } from '@/components/catalog/MealTicket';
import { formatNumber } from '@/lib/format';
import { changeText } from './changeText';
import type { RankedResult } from './rank';

/** Ratio goals show their own ratio; the rest show protein per 100 kcal, a fair yardstick. */
function highlightFor(
  objective: OptimisationObjective,
  result: RankedResult,
): TicketHighlight | undefined {
  if (
    objective === 'max_protein_per_dollar' ||
    objective === 'min_cost_with_protein' ||
    objective === 'balanced'
  ) {
    return undefined;
  }
  const { energyKcal, proteinG } = result.recommendation.meal.nutrients;
  return {
    label: 'Protein per 100 kcal',
    value:
      energyKcal && proteinG !== null
        ? `${formatNumber((proteinG / energyKcal) * 100, 1)} g`
        : null,
  };
}

export function ResultCard({
  result,
  objective,
}: {
  result: RankedResult;
  objective: OptimisationObjective;
}) {
  const { item, recommendation } = result;
  const { meal, changes, binding } = recommendation;
  const highlight = highlightFor(objective, result);
  const href = `${item.href}&order=${encodeURIComponent(orderParam(recommendation.selection))}`;

  return (
    <article className="space-y-3">
      <MealTicket
        meal={{
          itemName: item.name,
          vendorName: item.vendorName,
          sizeLabel: item.sizeLabel,
          isSample: item.isSample,
          energyKcal: meal.nutrients.energyKcal,
          proteinG: meal.nutrients.proteinG,
          priceCents: meal.priceCents,
        }}
        {...(highlight ? { highlight } : {})}
      />
      <div className="px-1 text-sm">
        {changes.length === 0 ? (
          <p className="text-ink-muted">Order it as it comes.</p>
        ) : (
          <ul className="space-y-1">
            {changes.map((change) => (
              <li key={changeText(change)} className="flex gap-2">
                <span aria-hidden className="text-beetroot">
                  •
                </span>
                {changeText(change)}
              </li>
            ))}
          </ul>
        )}
        {binding.length > 0 ? (
          <p className="mt-2 text-ink-muted">Limited by: {binding.join(', ').toLowerCase()}.</p>
        ) : null}
        {meal.accuracy === 'estimated' ? (
          <p className="mt-2 font-medium text-trust-estimated">Includes estimated figures.</p>
        ) : null}
        <Link
          to={href}
          className="mt-3 inline-block font-semibold text-beetroot hover:underline"
          aria-label={`Open this order: ${item.name}, ${item.sizeLabel}`}
        >
          Open this order
        </Link>
      </div>
    </article>
  );
}
