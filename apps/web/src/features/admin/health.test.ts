import { describe, expect, it } from 'vitest';
import type { SourceStatus } from './api';
import { accessLabel, scheduleHealth, sourceState } from './health';

const now = new Date('2026-12-02T00:00:00Z');

const source = (overrides: Partial<SourceStatus> = {}): SourceStatus => ({
  id: 's',
  slug: 'gyg-nutrition-guide',
  name: 'GYG guide',
  accessMethod: 'manual',
  accessAllowed: true,
  homepageUrl: null,
  enabled: true,
  intervalDays: 30,
  nextRunAt: '2026-12-30T00:00:00Z',
  lastAttemptAt: null,
  lastSuccessAt: '2026-11-30T00:00:00Z',
  pendingRequest: null,
  ...overrides,
});

describe('scheduleHealth', () => {
  it('is fine after a recent check, and stale after three quiet days', () => {
    expect(scheduleHealth('2026-12-01T17:00:00Z', now).kind).toBe('ok');
    expect(scheduleHealth('2026-11-28T17:00:00Z', now)).toEqual({
      kind: 'stale',
      lastCheck: '2026-11-28T17:00:00Z',
      days: 3,
    });
    expect(scheduleHealth(null, now).kind).toBe('never');
  });
});

describe('sourceState', () => {
  it('puts the most pressing state first', () => {
    const requested = source({
      pendingRequest: { id: 'r', requestedAt: '2026-12-01T00:00:00Z', note: null },
    });
    expect(sourceState(requested, now, true)).toBe('requested');
    expect(sourceState(source(), now, true)).toBe('awaiting-download');
    expect(sourceState(source({ enabled: false }), now, false)).toBe('paused');
    expect(sourceState(source({ lastSuccessAt: null }), now, false)).toBe('never-run');
    expect(sourceState(source({ nextRunAt: '2026-12-01T00:00:00Z' }), now, false)).toBe('due');
    expect(sourceState(source(), now, false)).toBe('up-to-date');
  });

  it('says how each source is refreshed', () => {
    expect(accessLabel(source())).toBe('By hand (terms rule out automation)');
    expect(accessLabel(source({ accessMethod: 'api' }))).toBe('Automatic');
  });
});
