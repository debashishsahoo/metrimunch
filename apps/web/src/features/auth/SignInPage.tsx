import { useState, type SubmitEvent } from 'react';
import { MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { emailSchema, sendMagicLink, signInWithGoogle } from './authActions';

type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'sent'; email: string }
  | { kind: 'error'; message: string };

export function SignInPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) {
      setStatus({
        kind: 'error',
        message: parsed.error.issues[0]?.message ?? 'Check the email address.',
      });
      return;
    }
    setStatus({ kind: 'sending' });
    try {
      await sendMagicLink(parsed.data);
      setStatus({ kind: 'sent', email: parsed.data });
    } catch {
      setStatus({
        kind: 'error',
        message: 'We couldn’t send the link. Check your connection and try again.',
      });
    }
  }

  async function handleGoogle() {
    try {
      await signInWithGoogle();
    } catch {
      setStatus({
        kind: 'error',
        message: 'Google sign-in isn’t available right now. Use an email link instead.',
      });
    }
  }

  if (status.kind === 'sent') {
    return (
      <div className="mx-auto max-w-md pt-6">
        <MailCheck aria-hidden className="size-10 text-protein" strokeWidth={1.6} />
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight">Check your inbox</h1>
        <p className="mt-2 text-ink-muted">
          We sent a sign-in link to <strong className="text-ink">{status.email}</strong>. Open it on
          this device to continue.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Save your progress">
        Browsing and calculators work without an account. Sign in to keep your diary, saved meals
        and targets across devices.
      </PageHeader>

      <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-3">
        <label htmlFor="email" className="block text-sm font-semibold">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
          aria-invalid={status.kind === 'error'}
          aria-describedby={status.kind === 'error' ? 'sign-in-error' : undefined}
          className="block h-12 w-full rounded-control border border-line bg-surface px-4 text-base outline-none focus:border-beetroot"
        />
        {status.kind === 'error' ? (
          <p id="sign-in-error" role="alert" className="text-sm text-beetroot">
            {status.message}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={status.kind === 'sending'}>
          {status.kind === 'sending' ? 'Sending link…' : 'Email me a sign-in link'}
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-sm text-ink-muted">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>

      <Button variant="secondary" size="lg" className="w-full" onClick={() => void handleGoogle()}>
        Continue with Google
      </Button>
    </div>
  );
}
