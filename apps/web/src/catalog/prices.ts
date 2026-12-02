import type { PriceChannel, VerificationStatus } from './types';

/**
 * Prices as the app uses them, and the rules for reading them. No database
 * access here, so anything can use these without pulling in the client.
 */

export interface PriceSighting {
  id: string;
  priceCents: number;
  channel: PriceChannel;
  isPromotion: boolean;
  promotionLabel: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  status: VerificationStatus;
  vendorSlug: string;
  vendorName: string;
  locationName: string | null;
  sourceDocumentId: string;
}

/** The latest sighting per vendor location and channel; older ones are history. */
export function currentSightings(history: PriceSighting[]): PriceSighting[] {
  const seen = new Set<string>();
  const current: PriceSighting[] = [];
  for (const sighting of history) {
    const key = `${sighting.vendorName}|${sighting.locationName ?? ''}|${sighting.channel}`;
    if (seen.has(key)) continue;
    seen.add(key);
    current.push(sighting);
  }
  return current;
}

export const channelLabels: Record<PriceChannel, string> = {
  in_store: 'In store',
  online_pickup: 'Online, pickup',
  online_delivery: 'Online, delivery',
  website_listing: 'Website listing',
};
