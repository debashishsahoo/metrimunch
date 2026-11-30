import { Link } from 'react-router';
import { UserRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { buttonStyles } from '@/components/ui/buttonStyles';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/features/auth/useAuth';
import { signOut } from '@/features/auth/authActions';
import { isAdmin } from '@/features/auth/roles';

export function YouPage() {
  const { session, isLoading } = useAuth();

  if (isLoading)
    return (
      <p className="text-ink-muted" role="status">
        Loading…
      </p>
    );

  if (!session) {
    return (
      <>
        <PageHeader title="You" />
        <EmptyState
          icon={UserRound}
          title="You’re browsing as a guest"
          action={
            <Link to="/sign-in" className={buttonStyles()}>
              Sign in to save
            </Link>
          }
        >
          Sign in to keep your diary, saved meals and targets across devices.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader title="You">Signed in as {session.user.email ?? 'your account'}.</PageHeader>
      <div className="flex flex-wrap gap-3">
        {isAdmin(session) ? (
          <Link to="/admin" className={buttonStyles({ variant: 'secondary' })}>
            Manage data
          </Link>
        ) : null}
        <Button variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </>
  );
}
