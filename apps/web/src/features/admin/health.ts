import type { SourceStatus } from './api';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The scheduled job checks daily. Allow a couple of missed days (GitHub's
 * scheduler is best-effort) before saying something's wrong.
 */
export const CHECK_STALE_AFTER_DAYS = 3;

export type ScheduleHealth =
  | { kind: 'never' }
  | { kind: 'ok'; lastCheck: string }
  | { kind: 'stale'; lastCheck: string; days: number };

export function scheduleHealth(lastCheck: string | null, now: Date): ScheduleHealth {
  if (lastCheck === null) return { kind: 'never' };
  const days = Math.floor((now.getTime() - new Date(lastCheck).getTime()) / DAY_MS);
  return days >= CHECK_STALE_AFTER_DAYS
    ? { kind: 'stale', lastCheck, days }
    : { kind: 'ok', lastCheck };
}

export type SourceState =
  'requested' | 'awaiting-download' | 'paused' | 'never-run' | 'due' | 'up-to-date';

/**
 * Where a source stands, most pressing first. `awaitingDownload` is true
 * while a "manual refresh due" reminder is open: the schedule has moved on,
 * but the source hasn't actually been refreshed.
 */
export function sourceState(
  source: SourceStatus,
  now: Date,
  awaitingDownload: boolean,
): SourceState {
  if (source.pendingRequest) return 'requested';
  if (awaitingDownload) return 'awaiting-download';
  if (!source.enabled) return 'paused';
  if (source.lastSuccessAt === null) return 'never-run';
  if (source.nextRunAt !== null && new Date(source.nextRunAt) <= now) return 'due';
  return 'up-to-date';
}

export const sourceStateLabels: Record<SourceState, string> = {
  requested: 'Refresh requested',
  'awaiting-download': 'Waiting for a manual download',
  paused: 'Schedule paused',
  'never-run': 'Never refreshed',
  due: 'Due',
  'up-to-date': 'Up to date',
};

/** How a source is refreshed, in words. */
export function accessLabel(source: Pick<SourceStatus, 'accessMethod' | 'accessAllowed'>): string {
  if (source.accessMethod === 'manual') return 'By hand (terms rule out automation)';
  return source.accessAllowed ? 'Automatic' : 'Automatic, but not yet allowed';
}
