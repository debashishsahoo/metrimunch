import { channelLabels, type PriceSighting } from '@/catalog/prices';
import { VendorMark } from '@/components/brand/VendorMark';
import { formatCents, formatDate } from '@/lib/format';
import { TrustNote } from './TrustNote';

/**
 * Prices are local: each one names its store, how it was bought and when it
 * was seen. There is deliberately no single "national" price.
 */
export function PriceList({ prices }: { prices: PriceSighting[] }) {
  if (prices.length === 0) {
    return <p className="text-ink-muted">No price has been recorded yet.</p>;
  }

  return (
    <ul className="divide-y divide-line">
      {prices.map((price) => (
        <li key={price.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
          <VendorMark slug={price.vendorSlug} name={price.vendorName} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{price.locationName ?? price.vendorName}</p>
            <p className="text-sm text-ink-muted">
              {channelLabels[price.channel]}
              {price.isPromotion
                ? `, on special${price.promotionLabel ? ` (${price.promotionLabel})` : ''}`
                : ''}
            </p>
            <TrustNote
              status={price.status}
              checkedAt={price.lastSeenAt}
              kind="price"
              className="mt-1"
            />
          </div>
          <div className="shrink-0 text-right">
            <p className="figures text-lg font-extrabold">{formatCents(price.priceCents)}</p>
            <p className="text-xs text-ink-muted">since {formatDate(price.firstSeenAt)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
