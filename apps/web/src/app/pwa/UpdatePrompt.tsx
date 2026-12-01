import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/Button';

/**
 * Registers the service worker, and asks before switching to a new version
 * so nothing someone is in the middle of is lost.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-card bg-ink p-4 text-sm text-paper shadow-raised lg:bottom-6"
    >
      <p className="flex-1">A new version of MetriMunch is ready.</p>
      <Button
        size="md"
        onClick={() => {
          void updateServiceWorker(true);
        }}
      >
        Reload
      </Button>
      <button
        type="button"
        onClick={() => {
          setNeedRefresh(false);
        }}
        className="min-h-11 px-2 font-semibold text-paper/80 hover:text-paper"
      >
        Later
      </button>
    </div>
  );
}
