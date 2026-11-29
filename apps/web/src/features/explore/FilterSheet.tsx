import { useEffect, useRef, type SubmitEvent } from 'react';
import { X } from 'lucide-react';
import { useCatalogFacets } from '@/catalog/facets';
import type { CatalogFilters } from '@/catalog/filters';
import { Button } from '@/components/ui/Button';

interface FilterSheetProps {
  open: boolean;
  filters: CatalogFilters;
  onApply: (changes: Partial<CatalogFilters>) => void;
  onClose: () => void;
}

/**
 * A native <dialog> gives focus trapping, Escape to close and a proper modal
 * role for free. On phones it sits at the bottom, within thumb reach.
 */
export function FilterSheet({ open, filters, onApply, onClose }: FilterSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const facets = useCatalogFacets();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const dollars = numberField(form, 'maxPrice');
    onApply({
      vendor: textField(form, 'vendor'),
      category: textField(form, 'category'),
      maxPrice: dollars === undefined ? undefined : Math.round(dollars * 100),
      maxKcal: numberField(form, 'maxKcal'),
      minProtein: numberField(form, 'minProtein'),
    });
    onClose();
  }

  const categories = (facets.data?.categories ?? []).filter(
    (category) => filters.kind === undefined || category.kind === filters.kind,
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="filters-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="m-0 mt-auto w-full max-w-none rounded-t-card bg-surface p-0 text-ink backdrop:bg-ink/40 sm:m-auto sm:max-w-md sm:rounded-card"
    >
      {/* Remount the form each time it opens so it shows the current filters. */}
      {open ? (
        <form
          onSubmit={handleSubmit}
          className="px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          <div className="flex items-center justify-between">
            <h2 id="filters-title" className="text-xl font-extrabold tracking-tight">
              Filters
            </h2>
            <button
              type="button"
              aria-label="Close filters"
              onClick={onClose}
              className="grid size-10 place-items-center rounded-full text-ink-muted hover:bg-sunken"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <NumberField
              name="maxPrice"
              label="Max price per serve ($)"
              step="0.5"
              defaultValue={filters.maxPrice === undefined ? '' : String(filters.maxPrice / 100)}
            />
            <NumberField
              name="maxKcal"
              label="Max energy (kcal)"
              step="10"
              defaultValue={filters.maxKcal === undefined ? '' : String(filters.maxKcal)}
            />
            <NumberField
              name="minProtein"
              label="Min protein (g)"
              step="1"
              defaultValue={filters.minProtein === undefined ? '' : String(filters.minProtein)}
            />
          </div>

          {filters.kind === undefined || filters.kind === 'restaurant' ? (
            <SelectField
              name="vendor"
              label="Restaurant"
              defaultValue={filters.vendor ?? ''}
              options={facets.data?.vendors ?? []}
              emptyLabel="Any restaurant"
            />
          ) : null}
          <SelectField
            name="category"
            label="Category"
            defaultValue={filters.category ?? ''}
            options={categories}
            emptyLabel="Any category"
          />

          <div className="mt-6 grid grid-cols-2 gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                onApply({
                  vendor: undefined,
                  category: undefined,
                  maxPrice: undefined,
                  maxKcal: undefined,
                  minProtein: undefined,
                });
                onClose();
              }}
            >
              Clear all
            </Button>
            <Button type="submit">Show results</Button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}

function textField(form: FormData, name: string): string | undefined {
  const value = form.get(name);
  return typeof value === 'string' && value !== '' ? value : undefined;
}

function numberField(form: FormData, name: string): number | undefined {
  const text = textField(form, name);
  if (text === undefined) return undefined;
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

interface NumberFieldProps {
  name: string;
  label: string;
  step: string;
  defaultValue: string;
}

function NumberField({ name, label, step, defaultValue }: NumberFieldProps) {
  const id = `filter-${name}`;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type="number"
        inputMode="decimal"
        min="0"
        step={step}
        defaultValue={defaultValue}
        placeholder="Any"
        className="mt-1 block h-11 w-full rounded-control border border-line bg-paper px-3 text-base outline-none focus:border-beetroot"
      />
    </div>
  );
}

interface SelectFieldProps {
  name: string;
  label: string;
  defaultValue: string;
  options: { value: string; label: string }[];
  emptyLabel: string;
}

function SelectField({ name, label, defaultValue, options, emptyLabel }: SelectFieldProps) {
  const id = `filter-${name}`;
  return (
    <div className="mt-3">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue}
        className="mt-1 block h-11 w-full rounded-control border border-line bg-paper px-3 text-base outline-none focus:border-beetroot"
      >
        <option value="">{emptyLabel}</option>
        {options.map((option) => (
          <option key={`${option.value}-${option.label}`} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
