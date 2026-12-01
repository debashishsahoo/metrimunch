import { ArrowDownUp } from 'lucide-react';
import { sortOptions, type SortKey } from '@/catalog/filters';

interface SortSelectProps {
  value: SortKey;
  onChange: (sort: SortKey) => void;
}

export function SortSelect({ value, onChange }: SortSelectProps) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Sort by</span>
      <ArrowDownUp
        aria-hidden
        className="pointer-events-none absolute left-3 size-4 text-ink-muted"
      />
      <select
        value={value}
        onChange={(event) => {
          onChange(event.target.value as SortKey);
        }}
        className="h-10 appearance-none rounded-control border border-line bg-surface pr-4 pl-9 text-sm font-medium outline-none focus:border-beetroot"
      >
        {Object.entries(sortOptions).map(([key, option]) => (
          <option key={key} value={key}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
