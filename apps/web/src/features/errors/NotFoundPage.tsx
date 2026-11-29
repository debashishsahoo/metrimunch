import { Link } from 'react-router';
import { buttonStyles } from '@/components/ui/buttonStyles';

export function NotFoundPage() {
  return (
    <div className="max-w-md pt-6">
      <h1 className="text-3xl font-extrabold tracking-tight">This page doesn’t exist</h1>
      <p className="mt-2 text-ink-muted">The link may be old, or the address may have a typo.</p>
      <Link to="/" className={`${buttonStyles({ variant: 'secondary' })} mt-6`}>
        Go to the home page
      </Link>
    </div>
  );
}
