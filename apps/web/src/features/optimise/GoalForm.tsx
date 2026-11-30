import { useState } from 'react';
import type { CompletenessPreset } from '@metrimunch/core';
import { cn } from '@/lib/cn';
import { completenessCopy, objectiveCopy, objectiveOrder, toggleVendor, type Goal } from './goal';

interface GoalFormProps {
  goal: Goal;
  vendors: { slug: string; name: string }[];
  onChange: (goal: Goal) => void;
}

/** The goal, its limits, how much the order may change, and where to look. */
export function GoalForm({ goal, vendors, onChange }: GoalFormProps) {
  const copy = objectiveCopy[goal.objective];
  const set = (patch: Partial<Goal>) => {
    onChange({ ...goal, ...patch });
  };

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <fieldset>
        <legend className="font-semibold">Goal</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {objectiveOrder.map((objective) => (
            <button
              key={objective}
              type="button"
              aria-pressed={goal.objective === objective}
              onClick={() => {
                set({ objective });
              }}
              className={cn(
                'min-h-10 rounded-chip border px-4 text-sm font-semibold',
                goal.objective === objective
                  ? 'border-beetroot bg-beetroot/10 text-beetroot'
                  : 'border-line bg-surface hover:border-ink-muted',
              )}
            >
              {objectiveCopy[objective].label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-ink-muted">{copy.description}</p>
      </fieldset>

      <fieldset>
        <legend className="font-semibold">Limits</legend>
        {goal.objective === 'target_range' ? (
          <div className="mt-2 grid grid-cols-2 gap-3">
            <NumberField
              label="Aim for (kcal)"
              value={goal.targetKcal}
              onChange={(value) => {
                set({ targetKcal: value ?? goal.targetKcal });
              }}
            />
            <NumberField
              label="Aim for protein (g)"
              value={goal.targetProtein}
              onChange={(value) => {
                set({ targetProtein: value ?? goal.targetProtein });
              }}
            />
          </div>
        ) : null}
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
          <NumberField
            label="Energy up to (kcal)"
            value={goal.maxKcal}
            required={copy.needs === 'maxKcal'}
            onChange={(maxKcal) => {
              set({ maxKcal });
            }}
          />
          <NumberField
            label="Protein at least (g)"
            value={goal.minProtein}
            required={copy.needs === 'minProtein'}
            onChange={(minProtein) => {
              set({ minProtein });
            }}
          />
          <NumberField
            label="Spend up to ($)"
            value={goal.budget}
            step="0.5"
            onChange={(budget) => {
              set({ budget });
            }}
          />
        </div>
      </fieldset>

      <fieldset>
        <legend className="font-semibold">How much can change</legend>
        <div className="mt-2 space-y-2">
          {(Object.keys(completenessCopy) as CompletenessPreset[]).map((preset) => (
            <label
              key={preset}
              className={cn(
                'flex cursor-pointer gap-3 rounded-control border px-3 py-2.5',
                goal.completeness === preset ? 'border-beetroot bg-beetroot/8' : 'border-line',
              )}
            >
              <input
                type="radio"
                name="completeness"
                className="mt-1 accent-beetroot"
                checked={goal.completeness === preset}
                onChange={() => {
                  set({ completeness: preset });
                }}
              />
              <span>
                <span className="block font-medium">{completenessCopy[preset].label}</span>
                <span className="block text-sm text-ink-muted">
                  {completenessCopy[preset].description}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {vendors.length > 1 ? (
        <fieldset>
          <legend className="font-semibold">Restaurants</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {vendors.map((vendor) => {
              const on = goal.vendors.length === 0 || goal.vendors.includes(vendor.slug);
              return (
                <button
                  key={vendor.slug}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    set({ vendors: toggleVendor(goal.vendors, vendor.slug, vendors) });
                  }}
                  className={cn(
                    'min-h-10 rounded-chip border px-4 text-sm font-semibold',
                    on ? 'border-protein bg-protein/10 text-protein' : 'border-line bg-surface',
                  )}
                >
                  {vendor.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}
    </form>
  );
}

function NumberField({
  label,
  value,
  required = false,
  step = '1',
  onChange,
}: {
  label: string;
  value: number | null;
  required?: boolean;
  step?: string;
  onChange: (value: number | null) => void;
}) {
  // Keep what's typed, so "0." or an empty box mid-edit isn't rewritten under the cursor.
  const [text, setText] = useState(value === null ? '' : String(value));
  return (
    <label className="block text-sm font-medium">
      {label}
      {required ? <span className="text-ink-muted"> (needed)</span> : null}
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step={step}
        value={text}
        onChange={(event) => {
          const typed = event.target.value;
          const number = Number(typed);
          setText(typed);
          onChange(typed === '' || !Number.isFinite(number) || number <= 0 ? null : number);
        }}
        className="mt-1 block h-11 w-full rounded-control border border-line bg-paper px-3 text-base font-normal"
      />
    </label>
  );
}
