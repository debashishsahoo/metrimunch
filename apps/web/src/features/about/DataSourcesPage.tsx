import { PageHeader } from '@/components/ui/PageHeader';
import { brand } from '@/config/brand';
import { usePublicSources } from './api';

const statuses = [
  {
    name: 'Official',
    meaning: 'Published by the restaurant, retailer or manufacturer.',
    tone: 'bg-trust-official',
  },
  {
    name: 'Derived',
    meaning: 'Exact arithmetic on official figures, such as the difference between two menu items.',
    tone: 'bg-trust-derived',
  },
  {
    name: 'Third-party',
    meaning: 'From an open database such as Open Food Facts, not the business itself.',
    tone: 'bg-trust-manual',
  },
  {
    name: 'Manually collected',
    meaning: 'Recorded by hand from a named store, listing or receipt, with the date.',
    tone: 'bg-trust-manual',
  },
  {
    name: 'Estimated',
    meaning: 'Calculated using an assumption. We always show how.',
    tone: 'bg-trust-estimated',
  },
  {
    name: 'Unavailable',
    meaning: 'The source doesn’t publish it. We show a dash, never a guess.',
    tone: 'bg-trust-unavailable',
  },
];

export function DataSourcesPage() {
  return (
    <article className="max-w-prose">
      <PageHeader title="Where our numbers come from">
        Every figure in {brand.name} links back to the document or listing it came from, and the
        date it was checked.
      </PageHeader>
      <h2 className="text-lg font-bold">How much to trust a number</h2>
      <ul className="mt-3 space-y-3">
        {statuses.map(({ name, meaning, tone }) => (
          <li key={name} className="flex gap-3">
            <span aria-hidden className={`mt-1.5 size-3 shrink-0 rounded-full ${tone}`} />
            <p>
              <strong>{name}.</strong> <span className="text-ink-muted">{meaning}</span>
            </p>
          </li>
        ))}
      </ul>
      <Sources />
      <p className="mt-6 text-ink-muted">{brand.disclaimer}</p>
      <p className="mt-2 text-ink-muted">
        Restaurant and retailer logos are their owners&rsquo; trademarks, taken from each
        one&rsquo;s own website and shown only to identify them.
      </p>
    </article>
  );
}

function Sources() {
  const sources = usePublicSources();
  if (!sources.data || sources.data.length === 0) return null;
  return (
    <>
      <h2 className="mt-8 text-lg font-bold">Our sources</h2>
      <ul className="mt-3 space-y-4">
        {sources.data.map((source) => (
          <li key={source.slug}>
            <p className="font-medium">
              {source.homepageUrl ? (
                <a
                  href={source.homepageUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="underline decoration-line underline-offset-4 hover:text-beetroot"
                >
                  {source.name}
                </a>
              ) : (
                source.name
              )}
            </p>
            {source.accessNotes ? (
              <p className="text-sm text-ink-muted">{source.accessNotes}</p>
            ) : null}
            {source.attribution ? <p className="text-sm">{source.attribution}</p> : null}
          </li>
        ))}
      </ul>
    </>
  );
}
