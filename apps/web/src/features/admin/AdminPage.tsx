import { useState } from 'react';
import { Link } from 'react-router';
import { ShieldCheck } from 'lucide-react';
import { DetailError } from '@/components/catalog/DetailStates';
import { Button } from '@/components/ui/Button';
import { buttonStyles } from '@/components/ui/buttonStyles';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Section } from '@/components/ui/Section';
import { isAdmin } from '@/features/auth/roles';
import { useAuth } from '@/features/auth/useAuth';
import { cn } from '@/lib/cn';
import { formatDate, formatNumber } from '@/lib/format';
import {
  useAdminActions,
  useLatestCheck,
  useOpenIssues,
  useRecentRuns,
  useSourceStatus,
  type ReviewIssue,
  type SourceStatus,
} from './api';
import {
  accessLabel,
  scheduleHealth,
  sourceState,
  sourceStateLabels,
  type SourceState,
} from './health';

/**
 * Data operations: where each source stands, what recent runs did, and the
 * review queue. Hidden from non-admins here, and refused to them by the
 * database regardless.
 */
export function AdminPage() {
  const { session, isLoading } = useAuth();
  if (isLoading) return null;
  if (!isAdmin(session)) {
    return (
      <>
        <PageHeader title="Admin" />
        <EmptyState
          icon={ShieldCheck}
          title="Admins only"
          action={
            <Link to="/you" className={buttonStyles({ variant: 'secondary' })}>
              Back to your account
            </Link>
          }
        >
          This page is for managing MetriMunch’s data.
        </EmptyState>
      </>
    );
  }
  return <AdminView reviewerId={session?.user.id ?? ''} />;
}

function AdminView({ reviewerId }: { reviewerId: string }) {
  const sources = useSourceStatus();
  const runs = useRecentRuns();
  const issues = useOpenIssues();
  const latestCheck = useLatestCheck();
  const now = new Date();
  const awaitingDownload = new Set(
    (issues.data ?? [])
      .filter((issue) => issue.code === 'manual_refresh_due')
      .flatMap((issue) => (issue.sourceId ? [issue.sourceId] : [])),
  );

  if (sources.isError || runs.isError || issues.isError || latestCheck.isError) {
    return (
      <DetailError
        onRetry={() => {
          void Promise.all([
            sources.refetch(),
            runs.refetch(),
            issues.refetch(),
            latestCheck.refetch(),
          ]);
        }}
      />
    );
  }

  return (
    <>
      <PageHeader title="Data">Sources, refreshes and the review queue.</PageHeader>
      <div className="space-y-5">
        {latestCheck.isSuccess ? <ScheduleBanner lastCheck={latestCheck.data} now={now} /> : null}
        <Section title="Sources">
          <ul className="divide-y divide-line">
            {(sources.data ?? []).map((source) => (
              <SourceRow
                key={source.id}
                source={source}
                state={sourceState(source, now, awaitingDownload.has(source.id))}
              />
            ))}
          </ul>
        </Section>
        <Section
          title="Review queue"
          aside={
            <span className="text-sm text-ink-muted">
              {formatNumber(issues.data?.length ?? 0)} open
            </span>
          }
        >
          <ReviewQueue
            issues={issues.data ?? []}
            sources={sources.data ?? []}
            reviewerId={reviewerId}
          />
        </Section>
        <Section title="Recent runs">
          {runs.data?.length === 0 ? (
            <p className="text-sm text-ink-muted">Nothing has run yet.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {(runs.data ?? []).map((run) => (
                <li key={run.id} className="py-2.5">
                  <p className="flex flex-wrap justify-between gap-x-3">
                    <span className="font-medium">{run.sourceName}</span>
                    <span className={run.status === 'failed' ? 'text-beetroot' : 'text-ink-muted'}>
                      {run.status.replace('_', ' ')}, {formatDate(run.startedAt)}
                    </span>
                  </p>
                  <p className="figures text-ink-muted">
                    {run.trigger.replace('_', ' ')}: {formatNumber(run.checked)} checked,{' '}
                    {formatNumber(run.new)} new, {formatNumber(run.changed)} changed,{' '}
                    {formatNumber(run.rejected)} rejected
                  </p>
                  {run.error ? <p className="text-beetroot">{run.error}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}

function ScheduleBanner({ lastCheck, now }: { lastCheck: string | null; now: Date }) {
  const health = scheduleHealth(lastCheck, now);
  if (health.kind === 'ok') {
    return (
      <p className="text-sm text-ink-muted">
        The scheduled refresh last checked for work on {formatDate(health.lastCheck)}.
      </p>
    );
  }
  return (
    <div
      role="status"
      className="rounded-card border border-trust-estimated/40 bg-surface p-4 text-sm"
    >
      <p className="font-semibold text-trust-estimated">
        {health.kind === 'never'
          ? 'The scheduled refresh hasn’t run yet.'
          : `The scheduled refresh hasn’t run for ${String(health.days)} days.`}
      </p>
      <p className="mt-1 text-ink-muted">
        {health.kind === 'never'
          ? 'It needs the METRIMUNCH_DATABASE_URL secret set in the GitHub repository.'
          : 'GitHub pauses scheduled workflows after 60 days without repository activity. Re-enable “Data refresh” in the repository’s Actions tab.'}
      </p>
    </div>
  );
}

const stateTone: Record<SourceState, string> = {
  requested: 'text-beetroot',
  'awaiting-download': 'text-trust-estimated',
  paused: 'text-ink-muted',
  'never-run': 'text-trust-estimated',
  due: 'text-trust-estimated',
  'up-to-date': 'text-protein',
};

function SourceRow({ source, state }: { source: SourceStatus; state: SourceState }) {
  const { requestRefresh, cancelRequest } = useAdminActions();
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-base font-medium">{source.name}</p>
        <p className="text-ink-muted">
          {accessLabel(source)}
          {source.intervalDays ? `, every ${String(source.intervalDays)} days` : ''}
        </p>
        <p className="text-ink-muted">
          Last refreshed {source.lastSuccessAt ? formatDate(source.lastSuccessAt) : 'never'}
          {source.nextRunAt ? `, next due ${formatDate(source.nextRunAt)}` : ''}
        </p>
        <p className={cn('font-semibold', stateTone[state])}>{sourceStateLabels[state]}</p>
      </div>
      {source.pendingRequest ? (
        <Button
          variant="quiet"
          disabled={cancelRequest.isPending}
          onClick={() => {
            if (source.pendingRequest) cancelRequest.mutate(source.pendingRequest.id);
          }}
        >
          Cancel request
        </Button>
      ) : (
        <Button
          variant="secondary"
          disabled={requestRefresh.isPending}
          onClick={() => {
            requestRefresh.mutate({ sourceId: source.id, note: null });
          }}
        >
          Request refresh
        </Button>
      )}
    </li>
  );
}

const issueTitles: Record<string, string> = {
  manual_refresh_due: 'Manual refresh due',
};

function ReviewQueue({
  issues,
  sources,
  reviewerId,
}: {
  issues: ReviewIssue[];
  sources: SourceStatus[];
  reviewerId: string;
}) {
  if (issues.length === 0) {
    return <p className="text-sm text-ink-muted">Nothing to review.</p>;
  }
  const names = new Map(sources.map((source) => [source.id, source.name]));
  return (
    <ul className="divide-y divide-line">
      {issues.map((issue) => (
        <IssueRow
          key={issue.id}
          issue={issue}
          sourceName={issue.sourceId ? (names.get(issue.sourceId) ?? null) : null}
          reviewerId={reviewerId}
        />
      ))}
    </ul>
  );
}

function IssueRow({
  issue,
  sourceName,
  reviewerId,
}: {
  issue: ReviewIssue;
  sourceName: string | null;
  reviewerId: string;
}) {
  const { reviewIssue } = useAdminActions();
  const [note, setNote] = useState('');
  const isReminder = issue.code === 'manual_refresh_due';
  const decide = (decision: 'accepted' | 'resolved') => {
    reviewIssue.mutate({ issueId: issue.id, decision, note: note.trim() || null, reviewerId });
  };

  return (
    <li className="py-3 text-sm">
      <p className="flex flex-wrap justify-between gap-x-3">
        <span className="font-medium">
          {issueTitles[issue.code] ?? issue.code.replaceAll('_', ' ')}
          {sourceName ? `, ${sourceName}` : ''}
        </span>
        <span
          className={cn(
            'font-semibold',
            issue.severity === 'error' ? 'text-beetroot' : 'text-ink-muted',
          )}
        >
          {issue.severity}
        </span>
      </p>
      <p className="mt-0.5">{issue.message}</p>
      {issue.where ? <p className="text-ink-muted">{issue.where}</p> : null}
      {isReminder ? (
        <p className="mt-1 text-ink-muted">Closes by itself when the source is refreshed.</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            aria-label="Note (optional)"
            placeholder="Note (optional)"
            value={note}
            maxLength={300}
            onChange={(event) => {
              setNote(event.target.value);
            }}
            className="h-10 min-w-0 flex-1 rounded-control border border-line bg-paper px-3"
          />
          <Button
            variant="secondary"
            disabled={reviewIssue.isPending}
            onClick={() => {
              decide('accepted');
            }}
          >
            Checked, it’s right
          </Button>
          <Button
            variant="quiet"
            disabled={reviewIssue.isPending}
            onClick={() => {
              decide('resolved');
            }}
          >
            Dismiss
          </Button>
        </div>
      )}
    </li>
  );
}
