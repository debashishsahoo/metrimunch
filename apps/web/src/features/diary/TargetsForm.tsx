import { useState, type SubmitEvent } from 'react';
import { kcalToKj, kjToKcal } from '@metrimunch/core';
import { Button } from '@/components/ui/Button';
import { targetsSchema, type Targets } from '@/diary/model';
import { formNumber } from '@/lib/formData';

interface TargetsFormProps {
  /** The targets in force now, to start from. */
  current: Targets | null;
  /** The day the new targets start. */
  from: string;
  saving: boolean;
  onSave: (targets: Targets) => void;
}

const fields = [
  { name: 'kcal', label: 'Energy (kcal)' },
  { name: 'proteinG', label: 'Protein (g)' },
  { name: 'carbohydrateG', label: 'Carbohydrate (g)' },
  { name: 'fatTotalG', label: 'Fat (g)' },
  { name: 'fibreG', label: 'Fibre (g)' },
  { name: 'sodiumMg', label: 'Sodium limit (mg)' },
  { name: 'budget', label: 'Daily budget ($)' },
] as const;

function initial(current: Targets | null, name: (typeof fields)[number]['name']): string {
  if (!current) return '';
  const value =
    name === 'kcal'
      ? current.energyKj === null
        ? null
        : Math.round(kjToKcal(current.energyKj))
      : name === 'budget'
        ? current.budgetCents === null
          ? null
          : current.budgetCents / 100
        : current[name];
  return value === null ? '' : String(value);
}

/**
 * Daily targets, starting from a given day. Earlier days keep the targets
 * they had, so changing a goal doesn't rewrite history.
 */
export function TargetsForm({ current, from, saving, onSave }: TargetsFormProps) {
  const [effectiveFrom, setEffectiveFrom] = useState(from);
  const [problem, setProblem] = useState<string | null>(null);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => formNumber(form, name);
    const kcal = read('kcal');
    const budget = read('budget');
    const parsed = targetsSchema.safeParse({
      effectiveFrom,
      // Whole kilojoules: 2,200 kcal is stored as 9,205 kJ and still reads back as 2,200.
      energyKj: kcal === null ? null : Math.round(kcalToKj(kcal)),
      proteinG: read('proteinG'),
      carbohydrateG: read('carbohydrateG'),
      fatTotalG: read('fatTotalG'),
      fibreG: read('fibreG'),
      sodiumMg: read('sodiumMg'),
      budgetCents: budget === null ? null : Math.round(budget * 100),
    });
    if (!parsed.success) {
      setProblem('Targets must be numbers of zero or more.');
      return;
    }
    setProblem(null);
    onSave(parsed.data);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        {fields.map((field) => (
          <label key={field.name} className="block text-sm font-medium">
            {field.label}
            <input
              name={field.name}
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              defaultValue={initial(current, field.name)}
              className="mt-1 block h-11 w-full rounded-control border border-line bg-paper px-3 text-base font-normal"
            />
          </label>
        ))}
        <label className="col-span-2 block text-sm font-medium">
          Starting from
          <input
            type="date"
            value={effectiveFrom}
            required
            onChange={(event) => {
              if (event.target.value) setEffectiveFrom(event.target.value);
            }}
            className="mt-1 block h-11 w-full rounded-control border border-line bg-paper px-3 text-base font-normal"
          />
        </label>
      </div>
      <p className="text-sm text-ink-muted">
        Leave any blank to skip it. Days before the start keep the targets they had.
      </p>
      {problem ? (
        <p role="alert" className="text-sm font-medium text-beetroot">
          {problem}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={saving}>
        Save targets
      </Button>
    </form>
  );
}
