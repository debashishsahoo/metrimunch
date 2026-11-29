import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from './useAuth';

/**
 * Landing page for magic links and OAuth. The Supabase client exchanges the
 * code in the URL on start-up; this page waits for that and moves on.
 */
export function AuthCallbackPage() {
  const { session, isLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (session) void navigate('/you', { replace: true });
  }, [session, navigate]);

  if (isLoading || session) {
    return (
      <p className="pt-6 text-ink-muted" role="status">
        Signing you in…
      </p>
    );
  }

  return (
    <div className="max-w-md pt-6">
      <h1 className="text-2xl font-extrabold tracking-tight">That link didn’t work</h1>
      <p className="mt-2 text-ink-muted">
        Sign-in links expire after one use or an hour. Request a new one and open it on this device.
      </p>
      <Link
        to="/sign-in"
        className="mt-4 inline-block font-semibold text-beetroot underline underline-offset-4"
      >
        Get a new sign-in link
      </Link>
    </div>
  );
}
