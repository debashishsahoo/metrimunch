import type { SubmitEvent } from 'react';
import { useCatalogFacets } from '@/catalog/facets';
import type { CatalogFilters } from '@/catalog/filters';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';

interface FilterSheetProps {
  open: boolean;
  filters: CatalogFilters;
  onApply: (changes: Partial<CatalogFilters>) => void;
  onClose: () => void;
}

/** Price, nutrition, restaurant and category filters for Explore. */
export function FilterSheet({ open, filters, onApply, onClose }: FilterSheetProps) {
  const facets = useCatalogFacets();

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
    <Sheet open={open} title="Filters" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-2 gap-3">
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
    </Sheet>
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
