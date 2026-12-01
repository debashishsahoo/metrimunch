import { describe, expect, it, vi } from 'vitest';
import { currentSightings, type PriceSighting } from './provenance';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

const sighting = (overrides: Partial<PriceSighting>): PriceSighting => ({
  id: 'a',
  priceCents: 250,
  channel: 'in_store',
  isPromotion: false,
  promotionLabel: null,
  firstSeenAt: '2026-11-01T00:00:00Z',
  lastSeenAt: '2026-11-29T00:00:00Z',
  status: 'manually_collected',
  vendorName: 'Sample Grocer',
  locationName: 'Carlton',
  sourceDocumentId: 'doc',
  ...overrides,
});

describe('currentSightings', () => {
  it('keeps only the newest price per store and channel', () => {
    const history = [
      sighting({ id: 'new', priceCents: 250 }),
      sighting({ id: 'old', priceCents: 275, lastSeenAt: '2026-10-31T00:00:00Z' }),
      sighting({ id: 'online', channel: 'website_listing', priceCents: 260 }),
      sighting({ id: 'other-store', locationName: 'Brunswick', priceCents: 240 }),
    ];
    expect(currentSightings(history).map((item) => item.id)).toEqual([
      'new',
      'online',
      'other-store',
    ]);
  });
});
