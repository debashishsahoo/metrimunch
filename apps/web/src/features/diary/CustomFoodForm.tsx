import { useState, type SubmitEvent } from 'react';
import { kcalToKj, kjToKcal, type Nutrients } from '@metrimunch/core';
import { Button } from '@/components/ui/Button';
import { customFoodSchema, type CustomFood } from '@/diary/model';
import { formNumber, formText } from '@/lib/formData';

interface CustomFoodFormProps {
  onSave: (food: CustomFood) => void;
  saving: boolean;
}

const nutrientFields: { name: keyof Nutrients; label: string }[] = [
  { name: 'proteinG', label: 'Protein (g)' },
  { name: 'fatTotalG', label: 'Fat (g)' },
  { name: 'fatSaturatedG', label: 'Saturated fat (g)' },
  { name: 'carbohydrateG', label: 'Carbohydrate (g)' },
  { name: 'sugarsG', label: 'Sugars (g)' },
  { name: 'fibreG', label: 'Fibre (g)' },
  { name: 'sodiumMg', label: 'Sodium (mg)' },
];

/**
 * A food that isn't in the catalog, typed in from a label. Australian labels
 * always give kJ and often Cal; if only one is given, the other is converted.
 */
export function CustomFoodForm({ onSave, saving }: CustomFoodFormProps) {
  const [problem, setProblem] = useState<string | null>(null);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const kj = formNumber(form, 'energyKj');
    const kcal = formNumber(form, 'energyKcal');
    const nutrients = Object.fromEntries(
      nutrientFields.map(({ name }) => [name, formNumber(form, name)]),
    ) as Omit<Nutrients, 'energyKj' | 'energyKcal'>;

    const parsed = customFoodSchema.safeParse({
      id: crypto.randomUUID(),
      name: formText(form, 'name') ?? '',
      brand: formText(form, 'brand'),
      servingQuantity: formNumber(form, 'servingQuantity'),
      servingUnit: form.get('servingUnit'),
      servingDescription: formText(form, 'servingDescription'),
      nutrients: {
        ...nutrients,
        // A converted figure is rounded to what a label would print.
        energyKj: kj ?? (kcal === null ? null : Math.round(kcalToKj(kcal))),
        energyKcal: kcal ?? (kj === null ? null : Math.round(kjToKcal(kj))),
      },
      notes: null,
    });
    if (!parsed.success) {
      setProblem('Check the name, the serve size and that every number is zero or more.');
      return;
    }
    if (parsed.data.nutrients.energyKj === null) {
      setProblem('Add the energy per serve, in kJ or Cal.');
      return;
    }
    setProblem(null);
    onSave(parsed.data);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <Field name="name" label="Name" className="col-span-2" required />
        <Field name="brand" label="Brand (optional)" className="col-span-2" />
        <Field name="servingQuantity" label="Serve size" type="number" required />
        <label className="block text-sm font-medium">
          Unit
          <select
            name="servingUnit"
            defaultValue="g"
            className="mt-1 block h-11 w-full rounded-control border border-line bg-paper px-3 text-base font-normal"
          >
            <option value="g">g</option>
            <option value="ml">ml</option>
            <option value="each">each</option>
          </select>
        </label>
        <Field
          name="servingDescription"
          label="Serve description (optional)"
          placeholder="e.g. 1 slice"
          className="col-span-2"
        />
      </div>

      <fieldset>
        <legend className="text-sm font-semibold">Per serve</legend>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <Field name="energyKj" label="Energy (kJ)" type="number" />
          <Field name="energyKcal" label="Energy (Cal)" type="number" />
          {nutrientFields.map((field) => (
            <Field key={field.name} name={field.name} label={field.label} type="number" />
          ))}
        </div>
        <p className="mt-2 text-sm text-ink-muted">Leave anything the label doesn’t show empty.</p>
      </fieldset>

      {problem ? (
        <p role="alert" className="text-sm font-medium text-beetroot">
          {problem}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={saving}>
        Save food
      </Button>
    </form>
  );
}

function Field({
  name,
  label,
  type = 'text',
  required = false,
  placeholder,
  className,
}: {
  name: string;
  label: string;
  type?: 'text' | 'number';
  required?: boolean;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={`block text-sm font-medium ${className ?? ''}`}>
      {label}
      <input
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        {...(type === 'number' ? { inputMode: 'decimal' as const, min: 0, step: 'any' } : {})}
        className="mt-1 block h-11 w-full rounded-control border border-line bg-paper px-3 text-base font-normal"
      />
    </label>
  );
}
