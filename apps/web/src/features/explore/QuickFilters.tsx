import { SlidersHorizontal } from 'lucide-react';
import type { CatalogFilters } from '@/catalog/filters';
import { cn } from '@/lib/cn';

/** One-tap versions of the most common filters. Each toggles a single value. */
const quickFilters = [
  { key: 'maxPrice', value: 1500, label: 'Under $15 a serve' },
  { key: 'minProtein', value: 30, label: '30 g+ protein' },
  { key: 'maxKcal', value: 600, label: 'Under 600 kcal' },
] as const;

interface QuickFiltersProps {
  filters: CatalogFilters;
  activeCount: number;
  onChange: (changes: Partial<CatalogFilters>) => void;
  onOpenFilters: () => void;
}

export function QuickFilters({ filters, activeCount, onChange, onOpenFilters }: QuickFiltersProps) {
  return (
    <div className="-mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
      <button
        type="button"
        onClick={onOpenFilters}
        className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-chip border border-ink bg-ink px-4 text-sm font-semibold text-paper"
      >
        <SlidersHorizontal aria-hidden className="size-4" />
        Filters{activeCount > 0 ? ` (${String(activeCount)})` : ''}
      </button>
      {quickFilters.map(({ key, value, label }) => {
        const isOn = filters[key] === value;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={isOn}
            onClick={() => {
              onChange({ [key]: isOn ? undefined : value });
            }}
            className={cn(
              'inline-flex min-h-10 shrink-0 items-center rounded-chip border px-4 text-sm font-medium transition-colors',
              isOn
                ? 'border-beetroot bg-beetroot/10 text-beetroot'
                : 'border-line bg-surface text-ink hover:border-ink-muted',
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
