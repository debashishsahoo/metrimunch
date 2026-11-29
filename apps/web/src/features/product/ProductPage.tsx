import { Link, useParams } from 'react-router';
import { DetailError, DetailLoading, DetailNotFound } from '@/components/catalog/DetailStates';
import { MealTicket } from '@/components/catalog/MealTicket';
import { NutritionPanel } from '@/components/catalog/NutritionPanel';
import { PriceList } from '@/components/catalog/PriceList';
import { SourceCitation } from '@/components/catalog/SourceCitation';
import { TrustNote } from '@/components/catalog/TrustNote';
import { SampleBadge } from '@/components/data/SampleBadge';
import { Section } from '@/components/ui/Section';
import { kcalPerStandardDrink, pricePerStandardDrinkCents } from '@metrimunch/core';
import { formatCents, formatQuantity } from '@/lib/format';
import { AlcoholFactsList } from './AlcoholFactsList';
import { PackComparison } from './PackComparison';
import { useProduct } from './api';

export function ProductPage() {
  const { slug = '' } = useParams();
  const product = useProduct(slug);

  if (product.isPending) return <DetailLoading />;
  if (product.isError) {
    return (
      <DetailError
        onRetry={() => {
          void product.refetch();
        }}
      />
    );
  }
  if (!product.data) return <DetailNotFound what="product" />;

  const detail = product.data;
  const serving =
    detail.servingQuantity !== null && detail.servingUnit !== null
      ? formatQuantity(detail.servingQuantity, detail.servingUnit)
      : null;
  const thisPack = detail.packs.find((pack) => pack.isCurrent);
  const servingPriceCents =
    thisPack?.pricePerServingCents == null ? null : Math.round(thisPack.pricePerServingCents);
  // For alcohol, protein per dollar means nothing; compare per standard drink instead.
  const perDrinkCents = detail.alcohol
    ? pricePerStandardDrinkCents(servingPriceCents, detail.alcohol.standardDrinks)
    : null;

  return (
    <article className="space-y-5">
      <header>
        <p className="text-sm text-ink-muted">
          {detail.brandName}
          {detail.categoryName && detail.categorySlug ? (
            <>
              ,{' '}
              <Link
                to={`/explore?category=${detail.categorySlug}`}
                className="hover:text-ink hover:underline"
              >
                {detail.categoryName}
              </Link>
            </>
          ) : null}
        </p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-[-0.03em] lg:text-4xl">
          {detail.name}
        </h1>
        <p className="mt-1 text-lg text-ink-muted">{detail.packDescription}</p>
        {detail.description ? (
          <p className="mt-2 max-w-prose text-ink-muted">{detail.description}</p>
        ) : null}
        {detail.isSample ? (
          <div className="mt-3">
            <SampleBadge />
          </div>
        ) : null}
      </header>

      <MealTicket
        compact
        meal={{
          itemName: detail.name,
          vendorName: detail.brandName,
          sizeLabel: null,
          isSample: detail.isSample,
          energyKcal: detail.perServing?.energyKcal ?? null,
          proteinG: detail.perServing?.proteinG ?? null,
          priceCents: servingPriceCents,
        }}
        {...(detail.alcohol
          ? {
              highlight: {
                label: 'Price per standard drink',
                value: perDrinkCents === null ? null : formatCents(Math.round(perDrinkCents)),
              },
            }
          : {})}
      />
      {thisPack && thisPack.priceCents !== thisPack.pricePerServingCents && serving ? (
        <p className="-mt-2 text-sm text-ink-muted">Price shown per {serving} serve.</p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <Section
          title="Nutrition"
          aside={serving ? <span className="text-sm text-ink-muted">{serving} serve</span> : null}
        >
          {detail.perServing || detail.per100 ? (
            <>
              <NutritionPanel
                perServing={detail.perServing}
                servingLabel="Per serve"
                per100={detail.per100}
                per100Label={`Per 100 ${detail.per100Unit}`}
              />
              {detail.nutritionIsScaled ? (
                <p className="mt-3 text-sm text-ink-muted">
                  Per-serve values are calculated from the per-100 {detail.per100Unit} panel.
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-ink-muted">
              The maker doesn’t publish nutrition information for this product.
              {detail.alcohol
                ? ' Alcoholic drinks are exempt from nutrition panels in Australia, so this is common for beer, wine and spirits.'
                : ''}{' '}
              We show nothing rather than an estimate.
            </p>
          )}
          {detail.nutritionStatus ? (
            <TrustNote
              status={detail.nutritionStatus}
              checkedAt={detail.nutritionCheckedAt}
              kind="nutrition"
              className="mt-3"
            />
          ) : null}
        </Section>

        <div className="space-y-5">
          {detail.alcohol ? (
            <Section title="Alcohol">
              <AlcoholFactsList
                facts={detail.alcohol}
                kcalPerDrink={kcalPerStandardDrink(
                  detail.perServing?.energyKcal ?? null,
                  detail.alcohol.standardDrinks,
                )}
              />
            </Section>
          ) : null}

          <Section title="Prices for this pack">
            <PriceList prices={detail.currentPrices} />
            {detail.olderPrices.length > 0 ? (
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer font-medium text-ink-muted hover:text-ink">
                  Earlier prices ({detail.olderPrices.length})
                </summary>
                <div className="mt-3">
                  <PriceList prices={detail.olderPrices} />
                </div>
              </details>
            ) : null}
          </Section>
        </div>
      </div>

      {detail.packs.length > 1 ? (
        <Section title="Pack sizes">
          <PackComparison packs={detail.packs} />
        </Section>
      ) : null}

      {detail.sources.length > 0 || detail.barcodes.length > 0 ? (
        <Section title="Sources">
          <ul className="space-y-3">
            {detail.sources.map((source) => (
              <li key={`${source.sourceName}-${source.title ?? ''}`}>
                <SourceCitation document={source} />
              </li>
            ))}
          </ul>
          {detail.barcodes.length > 0 ? (
            <p className="mt-3 text-sm text-ink-muted">Barcode {detail.barcodes.join(', ')}</p>
          ) : null}
        </Section>
      ) : null}
    </article>
  );
}
