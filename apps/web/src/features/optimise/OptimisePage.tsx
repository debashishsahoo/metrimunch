import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Sparkles } from 'lucide-react';
import { DetailError } from '@/components/catalog/DetailStates';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Section } from '@/components/ui/Section';
import { formatNumber } from '@/lib/format';
import { useOptimisableItems, type OptimisableItem } from './api';
import { GoalForm } from './GoalForm';
import {
  goalFromParams,
  goalProblem,
  goalToParams,
  needsPrice,
  toRequest,
  type Goal,
} from './goal';
import { rankResults } from './rank';
import { ResultCard } from './ResultCard';
import { useOptimisation } from './useOptimisation';

/** How many runners-up to list under the best at each restaurant. */
const MORE_RESULTS = 6;

export function OptimisePage() {
  const [params, setParams] = useSearchParams();
  // Derived from the URL text so it only changes when the URL does; the search
  // reruns whenever the goal or the item list changes identity.
  const search = params.toString();
  const goal = useMemo(() => goalFromParams(new URLSearchParams(search)), [search]);
  const items = useOptimisableItems();

  const vendors = useMemo(() => vendorsOf(items.data ?? []), [items.data]);
  const inScope = useMemo(
    () =>
      (items.data ?? []).filter(
        (item) => goal.vendors.length === 0 || goal.vendors.includes(item.vendorSlug),
      ),
    [items.data, goal.vendors],
  );
  // Price goals can only consider items with a recorded price.
  const priced = needsPrice(goal);
  const eligible = useMemo(
    () => (priced ? inScope.filter((item) => item.menu.places.length > 0) : inScope),
    [inScope, priced],
  );
  const problem = goalProblem(goal);
  const run = useOptimisation(problem ? undefined : eligible, toRequest(goal));

  const update = (next: Goal) => {
    setParams(goalToParams(next), { replace: true, preventScrollReset: true });
  };

  return (
    <>
      <PageHeader title="Optimise">
        Pick a goal and we’ll work out the best way to order it at each restaurant, using only
        published figures.
      </PageHeader>
      <a
        href="#results"
        className="mb-4 inline-block text-sm font-semibold text-beetroot hover:underline lg:hidden"
      >
        Jump to results
      </a>

      <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
        <Section title="Your goal" className="lg:sticky lg:top-24">
          <GoalForm goal={goal} vendors={vendors} onChange={update} />
        </Section>

        <div id="results" aria-live="polite" className="scroll-mt-20 space-y-5">
          {items.isError ? (
            <DetailError
              onRetry={() => {
                void items.refetch();
              }}
            />
          ) : problem ? (
            <EmptyState icon={Sparkles} title={problem}>
              This goal needs that limit to know what “enough” means.
            </EmptyState>
          ) : (
            <Results
              goal={goal}
              run={run}
              items={eligible}
              unpriced={inScope.length - eligible.length}
              loading={items.isPending}
            />
          )}
        </div>
      </div>
    </>
  );
}

function Results({
  goal,
  run,
  items,
  unpriced,
  loading,
}: {
  goal: Goal;
  run: ReturnType<typeof useOptimisation>;
  items: OptimisableItem[];
  unpriced: number;
  loading: boolean;
}) {
  const reply = run.status === 'done' ? run.reply : run.status === 'running' ? run.previous : null;
  if (loading || !reply) {
    return (
      <div role="status" aria-label="Finding the best orders" className="space-y-3">
        <div className="h-48 animate-pulse rounded-card bg-sunken" />
        <div className="h-48 animate-pulse rounded-card bg-sunken" />
      </div>
    );
  }

  const ranking = rankResults(items, reply);
  const shown = new Set(ranking.bestPerVendor.map((result) => result.item.variantId));
  const more = ranking.ranked
    .filter((result) => !shown.has(result.item.variantId))
    .slice(0, MORE_RESULTS);

  return (
    <div className={run.status === 'running' ? 'opacity-60 transition-opacity' : undefined}>
      {ranking.ranked.length === 0 ? (
        <EmptyState icon={Sparkles} title="Nothing fits yet">
          {unpriced > 0 && items.length === 0
            ? 'This goal needs prices, and none have been recorded for these restaurants yet.'
            : 'No order meets every limit. Try raising the energy limit or lowering the protein.'}
        </EmptyState>
      ) : (
        <>
          <h2 className="mb-3 text-lg font-bold tracking-tight">Best at each restaurant</h2>
          <div className="grid gap-6 2xl:grid-cols-2">
            {ranking.bestPerVendor.map((result) => (
              <ResultCard key={result.item.variantId} result={result} objective={goal.objective} />
            ))}
          </div>
          {more.length > 0 ? (
            <>
              <h2 className="mt-8 mb-3 text-lg font-bold tracking-tight">Also worth a look</h2>
              <div className="grid gap-6 2xl:grid-cols-2">
                {more.map((result) => (
                  <ResultCard
                    key={result.item.variantId}
                    result={result}
                    objective={goal.objective}
                  />
                ))}
              </div>
            </>
          ) : null}
        </>
      )}

      <p className="mt-6 text-sm text-ink-muted">
        {reply.results.every(({ result }) => result.complete)
          ? 'Searched every valid order'
          : 'Searched as far as the time limit allowed'}{' '}
        for {formatNumber(items.length)} menu items in {formatNumber(reply.elapsedMs)} ms.
        {ranking.noFit > 0
          ? ` ${formatNumber(ranking.noFit)} had no order within your limits.`
          : ''}
        {unpriced > 0
          ? ` ${formatNumber(unpriced)} were left out because they have no recorded price yet.`
          : ''}{' '}
        Changes the restaurant publishes no figures for are never suggested.
      </p>
    </div>
  );
}

function vendorsOf(items: OptimisableItem[]): { slug: string; name: string }[] {
  const bySlug = new Map(items.map((item) => [item.vendorSlug, item.vendorName]));
  return [...bySlug]
    .map(([slug, name]) => ({ slug, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
