import { formatNumber } from '@/lib/format';
import type { AlcoholFacts } from './api';

interface AlcoholFactsListProps {
  facts: AlcoholFacts;
  kcalPerDrink: number | null;
}

export function AlcoholFactsList({ facts, kcalPerDrink }: AlcoholFactsListProps) {
  return (
    <>
      <dl className="grid grid-cols-3 gap-3">
        <div>
          <dt className="text-sm text-ink-muted">Alcohol</dt>
          <dd className="figures text-xl font-extrabold">{formatNumber(facts.abvPercent, 1)}%</dd>
        </div>
        <div>
          <dt className="text-sm text-ink-muted">Container</dt>
          <dd className="figures text-xl font-extrabold">
            {facts.containerMl === null ? '—' : `${formatNumber(facts.containerMl)} ml`}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-ink-muted">Standard drinks</dt>
          <dd className="figures text-xl font-extrabold">
            {facts.standardDrinks === null ? '—' : formatNumber(facts.standardDrinks, 1)}
          </dd>
        </div>
        <div className="col-span-3">
          <dt className="text-sm text-ink-muted">Energy per standard drink</dt>
          <dd className="figures text-xl font-extrabold">
            {kcalPerDrink === null ? 'Not available' : `${formatNumber(kcalPerDrink)} kcal`}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-sm text-ink-muted">
        {facts.standardDrinksSource === 'label'
          ? 'Standard drinks as printed on the label.'
          : facts.standardDrinksSource === 'calculated'
            ? 'Standard drinks calculated from volume and alcohol content (10 g of alcohol each).'
            : 'Standard drinks unavailable.'}
      </p>
    </>
  );
}
