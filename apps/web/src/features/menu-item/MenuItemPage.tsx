import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  calculateMeal,
  chooseOne,
  defaultSelection,
  sameSelection,
  setQuantity,
  type Nutrients,
  type Selection,
} from '@metrimunch/core';
import { CompareButton } from '@/components/catalog/CompareButton';
import { AddToDiary } from '@/components/diary/AddToDiary';
import { entryFromMeal } from '@/diary/logging';
import { DetailError, DetailLoading, DetailNotFound } from '@/components/catalog/DetailStates';
import { MealTicket } from '@/components/catalog/MealTicket';
import { NutritionPanel } from '@/components/catalog/NutritionPanel';
import { PriceList } from '@/components/catalog/PriceList';
import { SourceCitation } from '@/components/catalog/SourceCitation';
import { TrustNote } from '@/components/catalog/TrustNote';
import { SampleBadge } from '@/components/data/SampleBadge';
import { Section } from '@/components/ui/Section';
import { cn } from '@/lib/cn';
import { formatCents, formatNumber } from '@/lib/format';
import { AccuracyNote } from './AccuracyNote';
import { useMenuItem, type MenuItemDetail } from './api';
import { CalculationTrace } from './CalculationTrace';
import { buildMenuModel } from '@/catalog/menu';
import { orderFromParam } from '@/catalog/order';
import { OptionControls } from './OptionControls';

export function MenuItemPage() {
  const { vendorSlug = '', itemSlug = '' } = useParams();
  const [params] = useSearchParams();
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
  // A new size starts from its own standard order.
  return <MenuItemView key={item.data.selectedSize} detail={item.data} />;
}

function MenuItemView({ detail }: { detail: MenuItemDetail }) {
  const [params, setParams] = useSearchParams();
  const [placeKey, setPlaceKey] = useState(detail.places[0]?.key ?? null);
  const model = useMemo(() => buildMenuModel(detail, placeKey), [detail, placeKey]);
  // An order shared from the optimiser opens as it was found; anything invalid falls back to standard.
  const [selection, setSelection] = useState<Selection>(
    () => orderFromParam(model, params.get('order')) ?? defaultSelection(model),
  );
  const meal = useMemo(() => calculateMeal(model, selection), [model, selection]);
  const standard = useMemo(() => calculateMeal(model, defaultSelection(model)), [model]);
  const isCustomised = !sameSelection(selection, defaultSelection(model));
  // Totals that leave out an unpublished change aren't shown as if they were the meal's.
  const totals = meal.anchor && meal.nutritionComplete ? meal.nutrients : null;
  const canCustomise = model.groups.length > 0;
  const sizeLabel = detail.sizes.find((size) => size.slug === detail.selectedSize)?.label;
  // The size matters in a diary ("Burrito Bowl, Mini"), but not when there's only one.
  const loggedName =
    detail.sizes.length > 1 && sizeLabel ? `${detail.name}, ${sizeLabel}` : detail.name;

  return (
    <article className="space-y-5 pb-24 lg:pb-0">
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
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {detail.isDefaultSize ? <CompareButton entryId={detail.variantId} /> : null}
          {detail.isSample ? <SampleBadge /> : null}
        </div>
      </header>

      {detail.sizes.length > 1 ? (
        <div role="group" aria-label="Size" className="flex flex-wrap gap-2">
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

      {/* On wide screens the live ticket sits beside the options and stays in view. */}
      <div
        className={cn(
          'grid gap-5',
          canCustomise && 'lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start',
        )}
      >
        <div className={cn(canCustomise && 'lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1')}>
          <p className="mb-2 text-sm font-semibold">
            {isCustomised ? 'Your order' : 'Standard order'}
          </p>
          <MealTicket
            compact
            meal={{
              itemName: detail.name,
              vendorName: detail.vendorName,
              sizeLabel: null,
              isSample: detail.isSample,
              energyKcal: totals?.energyKcal ?? null,
              proteinG: totals?.proteinG ?? null,
              priceCents: meal.priceCents,
            }}
          />
          <AccuracyNote meal={meal} className="mt-2" />
          <div className="mt-3">
            <AddToDiary
              summary={`${loggedName}${isCustomised ? ', customised' : ''}`}
              disabled={!meal.anchor}
              build={(placement) =>
                entryFromMeal(placement, {
                  variantId: detail.variantId,
                  itemName: loggedName,
                  selection,
                  meal,
                  quantity: 1,
                  customised: isCustomised,
                })
              }
            />
          </div>
        </div>

        {canCustomise ? (
          <Section
            className="lg:col-start-1 lg:row-start-1"
            title="Make it yours"
            aside={
              isCustomised ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelection(defaultSelection(model));
                  }}
                  className="text-sm font-semibold text-beetroot hover:underline"
                >
                  Back to standard
                </button>
              ) : null
            }
          >
            {detail.places.length > 1 ? (
              <label className="mb-4 block text-sm">
                <span className="font-semibold">Prices at</span>
                <select
                  value={placeKey ?? ''}
                  onChange={(event) => {
                    setPlaceKey(event.target.value);
                  }}
                  className="mt-1 block h-11 w-full rounded-control border border-line bg-paper px-3"
                >
                  {detail.places.map((place) => (
                    <option key={place.key} value={place.key}>
                      {place.label}, {formatCents(place.basePriceCents)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <OptionControls
              model={model}
              selection={selection}
              onChoose={(optionId) => {
                setSelection((current) => chooseOne(model, current, optionId));
              }}
              onQuantity={(optionId, quantity) => {
                setSelection((current) => setQuantity(current, optionId, quantity));
              }}
            />
            <div className="mt-6 border-t border-line pt-4">
              <CalculationTrace meal={meal} hasPrices={model.basePriceCents !== null} />
            </div>
          </Section>
        ) : null}
      </div>

      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <Section
          title="Nutrition"
          aside={
            detail.servingGrams && !isCustomised ? (
              <span className="text-sm text-ink-muted">
                {formatNumber(detail.servingGrams)} g serve
              </span>
            ) : null
          }
        >
          {isCustomised ? (
            <NutritionPanel
              perServing={standard.anchor ? standard.nutrients : null}
              servingLabel="Standard"
              per100={totals}
              per100Label="Your order"
            />
          ) : (
            <>
              {detail.standardBuildLabel ? (
                <p className="mb-3 text-sm text-ink-muted">
                  As standard: {detail.standardBuildLabel}.
                </p>
              ) : null}
              <NutritionPanel
                perServing={detail.perServing}
                servingLabel="Per serve"
                per100={detail.per100g}
                per100Label="Per 100 g"
              />
            </>
          )}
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

      {isCustomised ? <OrderBar meal={meal} totals={totals} /> : null}
    </article>
  );
}

/** Keeps the running total in view on phones while scrolling through options. */
function OrderBar({
  meal,
  totals,
}: {
  meal: ReturnType<typeof calculateMeal>;
  totals: Nutrients | null;
}) {
  const bar = useRef<HTMLDivElement>(null);
  // Other floating controls (the compare link) read this to sit above the bar.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--order-bar-height', `${String(bar.current?.offsetHeight ?? 0)}px`);
    return () => {
      root.style.removeProperty('--order-bar-height');
    };
  }, [meal.nutritionComplete]);

  return (
    <div
      ref={bar}
      className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-surface/95 px-4 py-2 backdrop-blur lg:hidden"
    >
      <dl className="figures mx-auto flex max-w-md justify-between text-sm" aria-label="Your order">
        <div>
          <dt className="sr-only">Energy</dt>
          <dd className="font-bold text-energy">
            {totals?.energyKcal == null ? '—' : formatNumber(totals.energyKcal)} kcal
          </dd>
        </div>
        <div>
          <dt className="sr-only">Protein</dt>
          <dd className="font-bold text-protein">
            {totals?.proteinG == null ? '—' : formatNumber(totals.proteinG, 1)} g protein
          </dd>
        </div>
        <div>
          <dt className="sr-only">Price</dt>
          <dd className="font-bold">
            {meal.priceCents === null ? 'No price' : formatCents(meal.priceCents)}
          </dd>
        </div>
      </dl>
      {!meal.nutritionComplete ? (
        <p className="mx-auto max-w-md text-xs text-trust-estimated">
          Some changes have no published nutrition
        </p>
      ) : null}
    </div>
  );
}
