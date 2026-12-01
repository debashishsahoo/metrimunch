import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

/**
 * The admin page's reads and writes. Row-level security only lets admins
 * see or change any of this; for anyone else these queries return nothing.
 */

export interface SourceStatus {
  id: string;
  slug: string;
  name: string;
  accessMethod: string;
  accessAllowed: boolean;
  homepageUrl: string | null;
  enabled: boolean;
  intervalDays: number | null;
  nextRunAt: string | null;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  pendingRequest: { id: string; requestedAt: string; note: string | null } | null;
}

async function fetchSources(): Promise<SourceStatus[]> {
  const { data, error } = await supabase
    .from('sources')
    .select(
      `id, slug, name, access_method, access_allowed, homepage_url,
       schedule:sync_schedules(enabled, interval_days, next_run_at, last_attempt_at, last_success_at),
       requests:refresh_requests(id, status, requested_at, note)`,
    )
    .eq('is_sample', false)
    .eq('requests.status', 'pending')
    .order('name');
  if (error) throw error;
  return data.map((row) => {
    const request = row.requests[0];
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      accessMethod: row.access_method,
      accessAllowed: row.access_allowed,
      homepageUrl: row.homepage_url,
      enabled: row.schedule?.enabled ?? false,
      intervalDays: row.schedule?.interval_days ?? null,
      nextRunAt: row.schedule?.next_run_at ?? null,
      lastAttemptAt: row.schedule?.last_attempt_at ?? null,
      lastSuccessAt: row.schedule?.last_success_at ?? null,
      pendingRequest: request
        ? { id: request.id, requestedAt: request.requested_at, note: request.note }
        : null,
    };
  });
}

export function useSourceStatus() {
  return useQuery({ queryKey: ['admin', 'sources'], queryFn: fetchSources });
}

export interface RunSummary {
  id: string;
  sourceName: string;
  trigger: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  checked: number;
  new: number;
  changed: number;
  rejected: number;
  error: string | null;
}

async function fetchRuns(): Promise<RunSummary[]> {
  const { data, error } = await supabase
    .from('ingestion_runs')
    .select(
      'id, trigger, status, started_at, finished_at, records_checked, records_new, records_changed, records_rejected, error_summary, source:sources!inner(name)',
    )
    .order('started_at', { ascending: false })
    .limit(15);
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    sourceName: row.source.name,
    trigger: row.trigger,
    status: row.status,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    checked: row.records_checked,
    new: row.records_new,
    changed: row.records_changed,
    rejected: row.records_rejected,
    error: row.error_summary,
  }));
}

export function useRecentRuns() {
  return useQuery({ queryKey: ['admin', 'runs'], queryFn: fetchRuns });
}

export interface ReviewIssue {
  id: string;
  code: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  createdAt: string;
  /** The source it concerns, from its run or (for reminders) the source itself. */
  sourceId: string | null;
  where: string | null;
}

async function fetchOpenIssues(): Promise<ReviewIssue[]> {
  const { data, error } = await supabase
    .from('data_quality_issues')
    .select(
      'id, issue_code, severity, message, details, created_at, entity_table, entity_id, run:ingestion_runs(source_id)',
    )
    .eq('status', 'open')
    // The enum is declared error, warning, info, so this puts errors first.
    .order('severity')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data.map((row) => {
    const details = (row.details ?? {}) as Record<string, unknown>;
    const where = [details.variant, details.at].filter((part) => typeof part === 'string');
    return {
      id: row.id,
      code: row.issue_code,
      severity: row.severity,
      message: row.message,
      createdAt: row.created_at,
      sourceId: row.entity_table === 'sources' ? row.entity_id : (row.run?.source_id ?? null),
      where: where.length > 0 ? where.join(', ') : null,
    };
  });
}

export function useOpenIssues() {
  return useQuery({ queryKey: ['admin', 'issues'], queryFn: fetchOpenIssues });
}

async function fetchLatestCheck(): Promise<string | null> {
  const { data, error } = await supabase
    .from('sync_checks')
    .select('checked_at')
    .order('checked_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.checked_at ?? null;
}

export function useLatestCheck() {
  return useQuery({ queryKey: ['admin', 'latest-check'], queryFn: fetchLatestCheck });
}

export function useAdminActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin'] });

  const requestRefresh = useMutation({
    mutationFn: async ({ sourceId, note }: { sourceId: string; note: string | null }) => {
      const { error } = await supabase
        .from('refresh_requests')
        .insert({ source_id: sourceId, note });
      if (error) throw error;
    },
    onSettled: refresh,
  });

  const cancelRequest = useMutation({
    mutationFn: async (requestId: string) => {
      const { error } = await supabase
        .from('refresh_requests')
        .update({ status: 'cancelled', handled_at: new Date().toISOString() })
        .eq('id', requestId);
      if (error) throw error;
    },
    onSettled: refresh,
  });

  const reviewIssue = useMutation({
    mutationFn: async ({
      issueId,
      decision,
      note,
      reviewerId,
    }: {
      issueId: string;
      decision: 'accepted' | 'resolved';
      note: string | null;
      reviewerId: string;
    }) => {
      const { error } = await supabase
        .from('data_quality_issues')
        .update({
          status: decision,
          resolved_at: new Date().toISOString(),
          resolved_by: reviewerId,
          resolution_note: note,
        })
        .eq('id', issueId);
      if (error) throw error;
    },
    onSettled: refresh,
  });

  return { requestRefresh, cancelRequest, reviewIssue };
}
