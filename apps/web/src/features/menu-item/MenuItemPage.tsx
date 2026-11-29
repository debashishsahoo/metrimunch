import { Link, useParams, useSearchParams } from 'react-router';
import { DetailError, DetailLoading, DetailNotFound } from '@/components/catalog/DetailStates';
import { MealTicket } from '@/components/catalog/MealTicket';
import { NutritionPanel } from '@/components/catalog/NutritionPanel';
import { PriceList } from '@/components/catalog/PriceList';
import { SourceCitation } from '@/components/catalog/SourceCitation';
import { TrustNote } from '@/components/catalog/TrustNote';
import { SampleBadge } from '@/components/data/SampleBadge';
import { Section } from '@/components/ui/Section';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { useMenuItem } from './api';
import { OptionList } from './OptionList';

export function MenuItemPage() {
  const { vendorSlug = '', itemSlug = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const item = useMenuItem(vendorSlug, itemSlug, params.get('size'));

  if (item.isPending) return <DetailLoading />;
  if (item.isError) {
    return (
      <DetailError
        onRetry={() => {
          void item.refetch();
        }}
      />
    );
  }
  if (!item.data) return <DetailNotFound what="menu item" />;

  const detail = item.data;
  const lowestPrice = detail.prices.reduce<number | null>(
    (lowest, price) => (lowest === null || price.priceCents < lowest ? price.priceCents : lowest),
    null,
  );

  return (
    <article className="space-y-5">
      <header>
        <p className="text-sm text-ink-muted">
          <Link
            to={`/explore?vendor=${detail.vendorSlug}&kind=restaurant`}
            className="hover:text-ink hover:underline"
          >
            {detail.vendorName}
          </Link>
          {detail.categoryName ? `, ${detail.categoryName}` : ''}
        </p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-[-0.03em] lg:text-4xl">
          {detail.name}
        </h1>
        {detail.description ? (
          <p className="mt-2 max-w-prose text-ink-muted">{detail.description}</p>
        ) : null}
        {detail.isSample ? (
          <div className="mt-3">
            <SampleBadge />
          </div>
        ) : null}
      </header>

      {detail.sizes.length > 1 ? (
        <div role="group" aria-label="Size" className="flex gap-2">
          {detail.sizes.map((size) => (
            <button
              key={size.slug}
              type="button"
              aria-pressed={size.slug === detail.selectedSize}
              onClick={() => {
                setParams({ size: size.slug }, { replace: true });
              }}
              className={cn(
                'min-h-10 rounded-chip border px-4 text-sm font-semibold',
                size.slug === detail.selectedSize
                  ? 'border-beetroot bg-beetroot/10 text-beetroot'
                  : 'border-line bg-surface',
              )}
            >
              {size.label}
            </button>
          ))}
        </div>
      ) : null}

      <MealTicket
        compact
        meal={{
          itemName: detail.name,
          vendorName: detail.vendorName,
          sizeLabel: null,
          isSample: detail.isSample,
          energyKcal: detail.perServing?.energyKcal ?? null,
          proteinG: detail.perServing?.proteinG ?? null,
          priceCents: lowestPrice,
        }}
      />

      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <Section
          title="Nutrition"
          aside={
            detail.servingGrams ? (
              <span className="text-sm text-ink-muted">
                {formatNumber(detail.servingGrams)} g serve
              </span>
            ) : null
          }
        >
          {detail.standardBuildLabel ? (
            <p className="mb-3 text-sm text-ink-muted">As standard: {detail.standardBuildLabel}.</p>
          ) : null}
          <NutritionPanel
            perServing={detail.perServing}
            servingLabel="Per serve"
            per100={detail.per100g}
            per100Label="Per 100 g"
          />
          <TrustNote
            status={detail.nutritionStatus}
            checkedAt={detail.nutritionCheckedAt}
            kind="nutrition"
            className="mt-4"
          />
        </Section>

        <div className="space-y-5">
          <Section title="Prices">
            <PriceList prices={detail.prices} />
          </Section>

          {detail.components.length > 0 ? (
            <Section title="What’s in it">
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                {detail.components.map((component) => (
                  <li key={component.name} className="flex justify-between gap-2">
                    <span>{component.name}</span>
                    {component.portion ? (
                      <span className="text-ink-muted">{component.portion}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      </div>

      {detail.groups.length > 0 ? (
        <Section title="Ways to change it">
          <OptionList groups={detail.groups} />
        </Section>
      ) : null}

      {detail.sources.length > 0 ? (
        <Section title="Sources">
          <ul className="space-y-3">
            {detail.sources.map((source) => (
              <li key={`${source.sourceName}-${source.title ?? ''}`}>
                <SourceCitation document={source} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </article>
  );
}
