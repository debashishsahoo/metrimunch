import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

interface SearchFieldProps {
  value: string;
  onSearch: (query: string) => void;
  autoFocus?: boolean;
}

const DEBOUNCE_MS = 250;

export function SearchField({ value, onSearch, autoFocus = false }: SearchFieldProps) {
  const [text, setText] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  // Follow outside changes, e.g. "Clear filters" or the back button. Adjusting
  // state during render (rather than in an effect) avoids an extra render pass.
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
  }

  useEffect(() => {
    if (text.trim() === value) return;
    const timer = window.setTimeout(() => {
      onSearch(text.trim());
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [text, value, onSearch]);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  return (
    <div className="relative">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-muted"
      />
      <label htmlFor="catalog-search" className="sr-only">
        Search meals, groceries and drinks
      </label>
      <input
        ref={inputRef}
        id="catalog-search"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        placeholder="Name, brand or restaurant"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
        className="h-12 w-full rounded-control border border-line bg-surface pr-12 pl-12 text-base outline-none placeholder:text-ink-muted focus:border-beetroot [&::-webkit-search-cancel-button]:hidden"
      />
      {text ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setText('');
            onSearch('');
            inputRef.current?.focus();
          }}
          className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-ink-muted hover:bg-sunken hover:text-ink"
        >
          <X aria-hidden className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
