import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { usePrefetch } from '@/app/prefetch';
import { Search } from 'lucide-react';
import type { CatalogEntry } from '@/catalog/types';
import { DetailError, DetailLoading, DetailNotFound } from '@/components/catalog/DetailStates';
import { formatCents, formatDate, formatNumber } from '@/lib/format';
import { VendorMark } from '@/components/brand/VendorMark';
import { storeName, useRestaurantMenu, type MenuSection } from './api';

export function RestaurantMenuPage() {
  const { vendorSlug = '' } = useParams();
  const menu = useRestaurantMenu(vendorSlug);
  const [query, setQuery] = useState('');

  const sections = useMemo(
    () => filterSections(menu.data?.sections ?? [], query),
    [menu.data, query],
  );

  if (menu.isPending) return <DetailLoading />;
  if (menu.isError) {
    return (
      <DetailError
        onRetry={() => {
          void menu.refetch();
        }}
      />
    );
  }
  if (!menu.data) return <DetailNotFound what="restaurant" />;

  const { name, priceLocationName, pricesSeenAt } = menu.data;

  return (
    <article className="space-y-6">
      <header>
        <p className="text-sm text-ink-muted">
          <Link to="/restaurants" className="hover:text-ink hover:underline">
            Restaurants
          </Link>
        </p>
        <div className="mt-2 flex items-center gap-4">
          <VendorMark slug={menu.data.slug} name={name} />
          <h1 className="text-3xl font-extrabold tracking-[-0.03em] lg:text-4xl">{name}</h1>
        </div>
        <p className="mt-2 max-w-prose text-ink-muted">
          Choose an item to see its macros, then change it to suit you: the totals update as you go.
          {priceLocationName
            ? ` Prices are from ${storeName(name, priceLocationName)}${pricesSeenAt ? `, checked ${formatDate(pricesSeenAt)}` : ''}.`
            : ' No prices have been recorded yet.'}
        </p>
      </header>

      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 space-y-3 bg-paper/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:top-20 lg:-mx-10 lg:px-10">
        <label className="relative block">
          <span className="sr-only">Search {name}’s menu</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
            placeholder={`Search ${name}`}
            className="h-11 w-full rounded-control border border-line bg-surface pr-3 pl-10"
          />
        </label>
        {sections.length > 1 ? (
          <nav aria-label="Menu sections">
            <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              {sections.map((section) => (
                <li key={section.slug} className="shrink-0">
                  <a
                    href={`#${section.slug}`}
                    className="inline-flex min-h-10 items-center rounded-chip border border-line bg-surface px-4 text-sm font-medium hover:border-beetroot hover:text-beetroot"
                  >
                    {section.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>

      {sections.length === 0 ? (
        <p className="text-ink-muted">
          Nothing on {name}’s menu matches “{query}”.
        </p>
      ) : (
        sections.map((section) => <MenuSectionList key={section.slug} section={section} />)
      )}
    </article>
  );
}

function filterSections(sections: MenuSection[], query: string): MenuSection[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return sections;
  return sections
    .map((section) => ({
      ...section,
      entries: section.entries.filter((entry) => {
        const text = `${entry.name} ${entry.detail ?? ''} ${section.name}`.toLowerCase();
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((section) => section.entries.length > 0);
}

function MenuSectionList({ section }: { section: MenuSection }) {
  return (
    <section
      id={section.slug}
      aria-labelledby={`heading-${section.slug}`}
      className="scroll-mt-48 lg:scroll-mt-56"
    >
      <h2 id={`heading-${section.slug}`} className="mb-3 text-xl font-bold tracking-tight">
        {section.name}
      </h2>
      <ul className="grid gap-2 lg:grid-cols-2">
        {section.entries.map((entry) => (
          <li key={entry.id}>
            <MenuRow entry={entry} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function MenuRow({ entry }: { entry: CatalogEntry }) {
  const prefetch = usePrefetch(entry.href);
  return (
    <Link
      to={entry.href}
      {...prefetch}
      className="group flex items-center justify-between gap-4 rounded-card bg-surface px-4 py-3 shadow-raised transition-shadow hover:ring-2 hover:ring-line"
    >
      <div className="min-w-0">
        <h3 className="leading-snug font-bold group-hover:text-beetroot">{entry.name}</h3>
        <p className="figures mt-0.5 text-sm text-ink-muted">
          {entry.detail ? `${entry.detail}, ` : ''}
          <span className="text-energy">
            {entry.energyKcal === null ? '— kcal' : `${formatNumber(entry.energyKcal)} kcal`}
          </span>
          {', '}
          <span className="text-protein">
            {entry.proteinG === null ? '— protein' : `${formatNumber(entry.proteinG, 1)} g protein`}
          </span>
        </p>
      </div>
      <p className="figures shrink-0 text-right font-extrabold">
        {entry.priceCents === null ? (
          <span className="text-sm font-normal text-ink-muted">No price</span>
        ) : (
          formatCents(entry.priceCents)
        )}
      </p>
    </Link>
  );
}
