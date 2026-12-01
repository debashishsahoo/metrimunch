import { CloudOff } from 'lucide-react';
import { useOnline } from './useOnline';

/** Says plainly when there's no connection, and what still works. */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <p
      role="status"
      className="flex items-center justify-center gap-2 bg-ink px-4 py-2 text-center text-sm text-paper"
    >
      <CloudOff aria-hidden className="size-4 shrink-0" />
      You’re offline. You can still see what you’ve looked at and use your diary; changes to an
      account save when you’re back.
    </p>
  );
}
