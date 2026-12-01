import type { CatalogKind } from '@/catalog/filters';
import { cn } from '@/lib/cn';

const tabs: { kind: CatalogKind | undefined; label: string }[] = [
  { kind: undefined, label: 'All' },
  { kind: 'restaurant', label: 'Restaurants' },
  { kind: 'grocery', label: 'Groceries' },
  { kind: 'alcohol', label: 'Alcohol' },
];

interface KindTabsProps {
  value: CatalogKind | undefined;
  onChange: (kind: CatalogKind | undefined) => void;
}

export function KindTabs({ value, onChange }: KindTabsProps) {
  return (
    <div role="group" aria-label="Show" className="grid grid-cols-4 rounded-control bg-sunken p-1">
      {tabs.map(({ kind, label }) => {
        const isActive = kind === value;
        return (
          <button
            key={label}
            type="button"
            aria-pressed={isActive}
            onClick={() => {
              onChange(kind);
            }}
            className={cn(
              'min-h-10 min-w-0 rounded-[0.65rem] px-1 text-[0.8125rem] font-semibold transition-colors sm:px-2 sm:text-sm',
              isActive ? 'bg-surface text-ink shadow-raised' : 'text-ink-muted hover:text-ink',
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
