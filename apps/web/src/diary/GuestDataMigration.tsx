import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useAuth } from '@/features/auth/useAuth';
import type { MigrationResult } from './migrateGuestData';

type Notice = { kind: 'moved'; result: MigrationResult } | { kind: 'failed' };

/**
 * When someone signs in, moves anything they logged as a guest on this
 * device into their account, and says so. If it fails, the data stays on the
 * device and is tried again next time.
 */
export function GuestDataMigration() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const queryClient = useQueryClient();
  const attempted = useRef<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (!userId || attempted.current === userId) return;
    attempted.current = userId;
    import('./runGuestMigration')
      .then(({ runGuestMigration }) => runGuestMigration(userId))
      .then((result) => {
        if (!result) return;
        setNotice({ kind: 'moved', result });
        void queryClient.invalidateQueries({ queryKey: ['diary'] });
      })
      .catch(() => {
        setNotice({ kind: 'failed' });
      });
  }, [userId, queryClient]);

  if (!notice) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 top-[calc(4rem+env(safe-area-inset-top))] z-50 mx-auto flex max-w-md items-start gap-3 rounded-card bg-ink p-4 text-sm text-paper shadow-raised lg:top-6"
    >
      <p className="flex-1">
        {notice.kind === 'moved'
          ? `Your diary from this device is now in your account (${String(notice.result.entries)} ${notice.result.entries === 1 ? 'entry' : 'entries'}).`
          : 'We couldn’t move your diary from this device into your account. It’s still here, and we’ll try again next time you sign in.'}
      </p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => {
          setNotice(null);
        }}
        className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-paper/10"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
