import { describe, expect, it } from 'vitest';
import { publicTables, pwaOptions } from '../../../pwa.config';

type Matcher = (options: { url: URL; request: Request }) => boolean;

const rule = pwaOptions.workbox?.runtimeCaching?.[0]?.urlPattern as Matcher;

function cached(path: string, method = 'GET'): boolean {
  const url = new URL(`https://example.supabase.co${path}`);
  return rule({ url, request: new Request(url, { method }) });
}

describe('offline cache rule', () => {
  it('keeps every public catalog table', () => {
    for (const table of publicTables) {
      expect(cached(`/rest/v1/${table}?select=*`), table).toBe(true);
    }
  });

  it('never keeps account, diary or admin data', () => {
    for (const table of [
      'diary_entries',
      'custom_foods',
      'daily_targets',
      'saved_meals',
      'refresh_requests',
    ]) {
      expect(cached(`/rest/v1/${table}?select=*`), table).toBe(false);
    }
  });

  it('skips a public table when it embeds private data', () => {
    const select = encodeURIComponent(
      'id, name, schedule:sync_schedules(enabled), requests:refresh_requests(id)',
    );
    expect(cached(`/rest/v1/sources?select=${select}`)).toBe(false);
  });

  it('only keeps reads, and only from the data API', () => {
    expect(cached('/rest/v1/catalog_entries', 'POST')).toBe(false);
    expect(cached('/auth/v1/user')).toBe(false);
  });
});
