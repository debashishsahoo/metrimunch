import { fetchAllPages } from '@/lib/paging';
import { supabase } from '@/lib/supabase';
import type { SourceDocument } from '@/components/catalog/SourceCitation';
import type { PriceChannel, VerificationStatus } from './types';

/** Loads the documents behind a set of values, keyed by document id. */
export async function fetchSourceDocuments(ids: string[]): Promise<Map<string, SourceDocument>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();

  const { data, error } = await supabase
    .from('source_documents')
    .select('id, title, url, effective_date, retrieved_at, source:sources!inner(name)')
    .in('id', unique);
  if (error) throw error;

  return new Map(
    data.map((row) => [
      row.id,
      {
        title: row.title,
        url: row.url,
        effectiveDate: row.effective_date,
        retrievedAt: row.retrieved_at,
        sourceName: row.source.name,
      },
    ]),
  );
}

export interface PriceSighting {
  id: string;
  priceCents: number;
  channel: PriceChannel;
  isPromotion: boolean;
  promotionLabel: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  status: VerificationStatus;
  vendorName: string;
  locationName: string | null;
  sourceDocumentId: string;
}

type PriceSubject = 'product_variant_id' | 'menu_item_variant_id' | 'modifier_option_id';

const priceColumns =
  'id, subject_id, price_cents, channel, is_promotion, promotion_label, first_seen_at, last_seen_at, verification_status, source_document_id, vendor:vendors!inner(name), location:vendor_locations(name)';

/** Every recorded price period for the given subjects, newest first. */
export async function fetchPriceHistory(
  subject: PriceSubject,
  ids: string[],
): Promise<Map<string, PriceSighting[]>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .from('price_observations')
    .select(priceColumns)
    .in(subject, ids)
    .order('last_seen_at', { ascending: false });
  if (error) throw error;
  return groupBySubject(data);
}

/** Every recorded price period for every subject of one kind, newest first. */
export async function fetchAllPriceHistory(
  subject: PriceSubject,
): Promise<Map<string, PriceSighting[]>> {
  const rows = await fetchAllPages((from, to) =>
    supabase
      .from('price_observations')
      .select(priceColumns)
      .not(subject, 'is', null)
      .order('last_seen_at', { ascending: false })
      .order('id')
      .range(from, to),
  );
  return groupBySubject(rows);
}

interface PriceRow {
  id: string;
  subject_id: string | null;
  price_cents: number;
  channel: PriceChannel;
  is_promotion: boolean;
  promotion_label: string | null;
  first_seen_at: string;
  last_seen_at: string;
  verification_status: VerificationStatus;
  source_document_id: string;
  vendor: { name: string };
  location: { name: string } | null;
}

function groupBySubject(rows: PriceRow[]): Map<string, PriceSighting[]> {
  const bySubject = new Map<string, PriceSighting[]>();
  for (const row of rows) {
    if (!row.subject_id) continue;
    const sightings = bySubject.get(row.subject_id) ?? [];
    sightings.push({
      id: row.id,
      priceCents: row.price_cents,
      channel: row.channel,
      isPromotion: row.is_promotion,
      promotionLabel: row.promotion_label,
      firstSeenAt: row.first_seen_at,
      lastSeenAt: row.last_seen_at,
      status: row.verification_status,
      vendorName: row.vendor.name,
      locationName: row.location?.name ?? null,
      sourceDocumentId: row.source_document_id,
    });
    bySubject.set(row.subject_id, sightings);
  }
  return bySubject;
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
