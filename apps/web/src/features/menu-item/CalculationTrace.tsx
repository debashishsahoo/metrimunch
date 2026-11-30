import type { CustomisedMeal, Term } from '@metrimunch/core';
import { statusLabel } from '@/catalog/verification';
import { formatCents, formatNumber } from '@/lib/format';

/** "659 kcal, 43.8 g protein" for the starting build; "+144 kcal, +27.2 g protein" for a change. */
function describeNutrients(term: Term, isStart: boolean): string {
  if (term.nutrients === null) return 'Nutrition not published';
  if (!isStart && term.nutrients.energyKcal === 0 && term.nutrients.proteinG === 0) {
    return 'No nutrition change';
  }
  const part = (value: number | null, digits: number, unit: string) => {
    if (value === null) return `— ${unit}`;
    const sign = isStart ? '' : value >= 0 ? '+' : '−';
    return `${sign}${formatNumber(isStart ? value : Math.abs(value), digits)} ${unit}`;
  };
  return `${part(term.nutrients.energyKcal, 0, 'kcal')}, ${part(term.nutrients.proteinG, 1, 'g protein')}`;
}

function isPriceOnly(term: Term): boolean {
  return term.nutrients?.energyKcal === 0 && term.nutrients.proteinG === 0;
}

/** Every line that went into the total, with where it came from. */
export function CalculationTrace({
  meal,
  hasPrices,
}: {
  meal: CustomisedMeal;
  hasPrices: boolean;
}) {
  // Without any recorded prices, lines that only exist to carry a price are noise.
  const terms = hasPrices
    ? meal.terms
    : meal.terms.filter((term, index) => index === 0 || !isPriceOnly(term));
  return (
    <details className="group text-sm">
      <summary className="cursor-pointer font-medium text-ink-muted hover:text-ink">
        How we calculated this
      </summary>
      <ol className="mt-3 space-y-2">
        {terms.map((term, index) => (
          <li
            key={`${term.label}-${String(index)}`}
            className="rounded-control bg-sunken px-3 py-2"
          >
            <div className="flex justify-between gap-3">
              <span className="font-medium">
                {index === 0 ? `Start: ${term.label}` : term.label}
              </span>
              <span className="figures shrink-0">
                {!hasPrices
                  ? ''
                  : term.priceCents === null
                    ? 'Price unknown'
                    : term.priceCents === 0
                      ? ''
                      : `${index === 0 ? '' : '+'}${formatCents(term.priceCents)}`}
              </span>
            </div>
            <p className="figures text-ink-muted">
              {describeNutrients(term, index === 0)}. {statusLabel(term.status)}.
              {term.note ? ` ${term.note}` : ''}
            </p>
          </li>
        ))}
      </ol>
      {!hasPrices ? (
        <p className="mt-3 text-ink-muted">No prices have been recorded for this item yet.</p>
      ) : null}
      {!meal.nutritionComplete ? (
        <p className="mt-3 text-trust-estimated">
          Totals leave out changes the restaurant doesn’t publish figures for, so they aren’t
          complete.
        </p>
      ) : null}
    </details>
  );
}
