import { Check, Plus } from 'lucide-react';
import { MAX_COMPARED, useCompareList } from '@/catalog/compareList';
import { cn } from '@/lib/cn';

/** Adds an item to (or removes it from) the comparison list. */
export function CompareButton({ entryId }: { entryId: string }) {
  const { ids, toggle, isFull } = useCompareList();
  const added = ids.includes(entryId);
  const disabled = !added && isFull;

  return (
    <button
      type="button"
      aria-pressed={added}
      disabled={disabled}
      title={disabled ? `You can compare up to ${String(MAX_COMPARED)} items` : undefined}
      onClick={() => {
        toggle(entryId);
      }}
      className={cn(
        'inline-flex min-h-10 items-center gap-2 rounded-chip border px-4 text-sm font-semibold transition-colors disabled:opacity-50',
        added
          ? 'border-protein bg-protein/10 text-protein'
          : 'border-line bg-surface hover:border-ink-muted',
      )}
    >
      {added ? <Check aria-hidden className="size-4" /> : <Plus aria-hidden className="size-4" />}
      {added ? 'In comparison' : 'Compare'}
    </button>
  );
}
