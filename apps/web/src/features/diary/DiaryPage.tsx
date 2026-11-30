import { useState, type SubmitEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { dayTotals, targetsOn } from '@metrimunch/core';
import { DetailError } from '@/components/catalog/DetailStates';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sheet } from '@/components/ui/Sheet';
import { addDays, describeDay, today } from '@/diary/dates';
import { useDay, useDiaryActions, useTargets } from '@/diary/hooks';
import { slotForTime } from '@/diary/logging';
import { mealSlots, slotLabels, type DiaryEntry, type MealSlot } from '@/diary/model';
import { formatNumber } from '@/lib/format';
import { formText } from '@/lib/formData';
import { AddFoodSheet } from './AddFoodSheet';
import { DaySummary } from './DaySummary';
import { EntryRow } from './EntryRow';
import { TargetsForm } from './TargetsForm';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function DiaryPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('date');
  const date = requested && ISO_DATE.test(requested) ? requested : today();
  const day = useDay(date);
  const targets = useTargets();
  const actions = useDiaryActions();

  const [adding, setAdding] = useState<MealSlot | null>(null);
  const [editingTargets, setEditingTargets] = useState(false);
  const [saving, setSaving] = useState<MealSlot | null>(null);

  const goTo = (next: string) => {
    setParams(next === today() ? {} : { date: next }, { replace: true });
  };
  const entries = day.data ?? [];
  const currentTargets = targetsOn(date, targets.data ?? []);

  return (
    <>
      <PageHeader title="Diary">
        {actions.isGuest ? (
          <>
            Saved on this device.{' '}
            <Link to="/sign-in" className="font-semibold text-beetroot hover:underline">
              Sign in
            </Link>{' '}
            to keep it across devices.
          </>
        ) : (
          'Everything you eat and drink, and how it adds up.'
        )}
      </PageHeader>

      <nav aria-label="Day" className="mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          aria-label="Previous day"
          onClick={() => {
            goTo(addDays(date, -1));
          }}
          className="grid size-11 place-items-center rounded-full hover:bg-sunken"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
        <div className="text-center">
          <p className="text-lg font-bold">{describeDay(date)}</p>
          {date !== today() ? (
            <button
              type="button"
              onClick={() => {
                goTo(today());
              }}
              className="text-sm font-semibold text-beetroot hover:underline"
            >
              Back to today
            </button>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Next day"
          onClick={() => {
            goTo(addDays(date, 1));
          }}
          className="grid size-11 place-items-center rounded-full hover:bg-sunken"
        >
          <ChevronRight aria-hidden className="size-5" />
        </button>
      </nav>

      {day.isError ? (
        <DetailError
          onRetry={() => {
            void day.refetch();
          }}
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          {/* Totals first on phones; beside the meals on wide screens. */}
          <aside
            aria-label="Day summary"
            className="space-y-3 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1"
          >
            <DaySummary totals={dayTotals(entries)} targets={currentTargets} />
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={() => {
                  setAdding(slotForTime());
                }}
              >
                <Plus aria-hidden className="size-4" />
                Add food or drink
              </Button>
              <Button
                variant="quiet"
                onClick={() => {
                  setEditingTargets(true);
                }}
              >
                {currentTargets ? 'Change targets' : 'Set targets'}
              </Button>
            </div>
          </aside>
          <div className="space-y-3 lg:col-start-1 lg:row-start-1">
            {mealSlots.map((slot) => (
              <SlotSection
                key={slot}
                slot={slot}
                entries={entries.filter((entry) => entry.slot === slot)}
                onAdd={() => {
                  setAdding(slot);
                }}
                onSave={() => {
                  setSaving(slot);
                }}
                onChange={(entry) => {
                  actions.updateEntry.mutate(entry);
                }}
                onDelete={(id) => {
                  actions.deleteEntry.mutate(id);
                }}
              />
            ))}
          </div>
        </div>
      )}

      {adding ? (
        <AddFoodSheet
          open
          date={date}
          slot={adding}
          onClose={() => {
            setAdding(null);
          }}
        />
      ) : null}

      <Sheet
        open={editingTargets}
        title="Daily targets"
        onClose={() => {
          setEditingTargets(false);
        }}
      >
        <TargetsForm
          current={currentTargets}
          from={date}
          saving={actions.saveTargets.isPending}
          onSave={(next) => {
            actions.saveTargets.mutate(next, {
              onSuccess: () => {
                setEditingTargets(false);
              },
            });
          }}
        />
      </Sheet>

      <SaveMealSheet
        slot={saving}
        entries={entries.filter((entry) => entry.slot === saving)}
        onClose={() => {
          setSaving(null);
        }}
      />
    </>
  );
}

function SlotSection({
  slot,
  entries,
  onAdd,
  onSave,
  onChange,
  onDelete,
}: {
  slot: MealSlot;
  entries: DiaryEntry[];
  onAdd: () => void;
  onSave: () => void;
  onChange: (entry: DiaryEntry) => void;
  onDelete: (id: string) => void;
}) {
  const kcal = entries.reduce((sum, entry) => sum + (entry.nutrients.energyKcal ?? 0), 0);
  if (entries.length === 0) {
    // Empty meals stay out of the way: one line with a way to add.
    return (
      <section
        aria-label={slotLabels[slot]}
        className="flex items-center justify-between rounded-card bg-surface px-5 py-3 shadow-raised"
      >
        <h2 className="font-bold tracking-tight text-ink-muted">{slotLabels[slot]}</h2>
        <button
          type="button"
          onClick={onAdd}
          className="min-h-10 text-sm font-semibold text-beetroot hover:underline"
        >
          Add
        </button>
      </section>
    );
  }
  return (
    <section aria-labelledby={`slot-${slot}`} className="rounded-card bg-surface p-5 shadow-raised">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={`slot-${slot}`} className="text-lg font-bold tracking-tight">
          {slotLabels[slot]}
        </h2>
        <span className="figures text-sm text-ink-muted">{formatNumber(kcal)} kcal</span>
      </div>
      <ul className="divide-y divide-line">
        {entries.map((entry) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            onChange={onChange}
            onDelete={() => {
              onDelete(entry.id);
            }}
          />
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap gap-x-4">
        <button
          type="button"
          onClick={onAdd}
          className="min-h-10 text-sm font-semibold text-beetroot hover:underline"
        >
          Add to {slotLabels[slot].toLowerCase()}
        </button>
        {entries.some((entry) => entry.item) ? (
          <button
            type="button"
            onClick={onSave}
            className="min-h-10 text-sm font-semibold text-ink-muted hover:text-ink hover:underline"
          >
            Save as a meal
          </button>
        ) : null}
      </div>
    </section>
  );
}

/** Saves a meal's entries as a template to log again later. */
function SaveMealSheet({
  slot,
  entries,
  onClose,
}: {
  slot: MealSlot | null;
  entries: DiaryEntry[];
  onClose: () => void;
}) {
  const { saveMeal } = useDiaryActions();
  // Only entries linked to something can be recalculated later.
  const linked = entries.flatMap((entry) => (entry.item ? [{ ...entry, item: entry.item }] : []));

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = formText(new FormData(event.currentTarget), 'name');
    if (!name || linked.length === 0) return;
    saveMeal.mutate(
      {
        id: crypto.randomUUID(),
        name,
        items: linked.map((entry) => ({
          id: crypto.randomUUID(),
          item: entry.item,
          itemName: entry.itemName,
          selections: entry.selections,
          quantity: entry.quantity,
        })),
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Sheet open={slot !== null} title="Save as a meal" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <ul className="text-sm text-ink-muted">
          {linked.map((entry) => (
            <li key={entry.id}>{entry.itemName}</li>
          ))}
        </ul>
        <label className="block text-sm font-medium">
          Name
          <input
            name="name"
            required
            maxLength={120}
            defaultValue={slot ? slotLabels[slot] : ''}
            className="mt-1 block h-11 w-full rounded-control border border-line bg-paper px-3 text-base font-normal"
          />
        </label>
        <p className="text-sm text-ink-muted">
          When you add it again, it uses the latest nutrition and prices.
        </p>
        <Button type="submit" className="w-full" disabled={saveMeal.isPending}>
          Save meal
        </Button>
      </form>
    </Sheet>
  );
}
