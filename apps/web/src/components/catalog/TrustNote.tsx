import { describeAge, freshnessOf, type ValueKind } from '@metrimunch/core';
import { verificationPresentation } from '@/catalog/verification';
import type { VerificationStatus } from '@/catalog/types';
import { cn } from '@/lib/cn';

interface TrustNoteProps {
  status: VerificationStatus | null;
  checkedAt?: string | null;
  kind: ValueKind;
  className?: string;
}

/**
 * A one-line statement of how far to trust a value and how old it is,
 * e.g. "Official, checked 3 days ago". Old values are called out.
 */
export function TrustNote({ status, checkedAt, kind, className }: TrustNoteProps) {
  if (status === null) {
    return (
      <p className={cn('text-sm text-ink-muted', className)}>
        <span aria-hidden className="mr-2 inline-block size-2 rounded-full bg-trust-unavailable" />
        Not published by the source
      </p>
    );
  }

  const presentation = verificationPresentation[status];
  const checked = checkedAt ? new Date(checkedAt) : null;
  const freshness = checked ? freshnessOf(checked, kind) : null;

  return (
    <p className={cn('text-sm text-ink-muted', className)}>
      <span
        aria-hidden
        className={cn('mr-2 inline-block size-2 rounded-full', presentation.dotClass)}
      />
      <span title={presentation.description} className="font-medium text-ink">
        {presentation.label}
      </span>
      {checked ? (
        <>
          {', '}
          <span className={cn(freshness !== 'fresh' && 'font-medium text-trust-estimated')}>
            {freshness === 'stale' ? 'last checked' : 'checked'} {describeAge(checked)}
          </span>
        </>
      ) : null}
    </p>
  );
}
