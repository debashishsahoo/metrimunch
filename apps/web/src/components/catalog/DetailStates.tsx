import { Link } from 'react-router';
import { buttonStyles } from '@/components/ui/buttonStyles';
import { Button } from '@/components/ui/Button';

export function DetailLoading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <div className="h-10 w-2/3 animate-pulse rounded-control bg-sunken" />
      <div className="h-5 w-1/3 animate-pulse rounded-control bg-sunken" />
      <div className="h-32 animate-pulse rounded-card bg-sunken" />
      <div className="h-72 animate-pulse rounded-card bg-sunken" />
    </div>
  );
}

export function DetailError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="max-w-md">
      <h1 className="text-2xl font-extrabold tracking-tight">This page couldn’t load</h1>
      <p className="mt-2 text-ink-muted">Check your connection, then try again.</p>
      <Button variant="secondary" className="mt-4" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export function DetailNotFound({ what }: { what: string }) {
  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-extrabold tracking-tight">We don’t have this {what}</h1>
      <p className="mt-2 text-ink-muted">It may have been removed, or the link may be wrong.</p>
      <Link to="/explore" className={`${buttonStyles({ variant: 'secondary' })} mt-4`}>
        Browse everything
      </Link>
    </div>
  );
}
