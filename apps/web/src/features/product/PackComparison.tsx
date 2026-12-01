import { Link } from 'react-router';
import type { CatalogEntry } from '@/catalog/types';
import { cn } from '@/lib/cn';
import { formatCents, formatUnitPrice } from '@/lib/format';

/** The same product in each pack size, cheapest per serve first, compared by unit price. */
export function PackComparison({ packs }: { packs: (CatalogEntry & { isCurrent: boolean })[] }) {
  return (
    <ul className="divide-y divide-line">
      {packs.map((pack) => (
        <li key={pack.id}>
          <Link
            to={pack.href}
            aria-current={pack.isCurrent ? 'page' : undefined}
            className={cn(
              'flex items-center justify-between gap-4 py-3',
              pack.isCurrent ? 'pointer-events-none' : 'hover:text-beetroot',
            )}
          >
            <span className="font-semibold">
              {pack.detail}
              {pack.isCurrent ? (
                <span className="ml-2 text-sm font-normal text-ink-muted">This pack</span>
              ) : null}
            </span>
            <span className="figures text-right">
              <span className="block font-bold">
                {pack.priceCents === null ? 'No price' : formatCents(pack.priceCents)}
              </span>
              {pack.unitPriceCents !== null &&
              pack.unitPriceMeasure &&
              pack.unitPriceMeasure !== 'each' ? (
                <span className="block text-sm text-ink-muted">
                  {formatUnitPrice(pack.unitPriceCents, pack.unitPriceMeasure)}
                </span>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
