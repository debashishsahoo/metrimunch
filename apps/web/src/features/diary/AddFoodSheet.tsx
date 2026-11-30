import { useDeferredValue, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { escapeLike } from '@/catalog/api';
import { SlotPicker } from '@/components/diary/SlotPicker';
import { Sheet } from '@/components/ui/Sheet';
import { useCustomFoods, useDiaryActions, useRecentEntries, useSavedMeals } from '@/diary/hooks';
import {
  catalogServingColumns,
  copyEntry,
  entryFromCustomFood,
  entryFromServing,
  toCatalogServing,
  type Placement,
} from '@/diary/logging';
import type { DiaryEntry, MealSlot } from '@/diary/model';
import { entriesForSavedMeal } from '@/diary/savedMeals';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { CustomFoodForm } from './CustomFoodForm';

type Tab = 'search' | 'recent' | 'foods' | 'meals';
const tabs: { id: Tab; label: string }[] = [
  { id: 'search', label: 'Search' },
  { id: 'recent', label: 'Recent' },
  { id: 'foods', label: 'My foods' },
  { id: 'meals', label: 'Meals' },
];

interface AddFoodSheetProps {
  open: boolean;
  date: string;
  slot: MealSlot;
  onClose: () => void;
}

/** Everything that can be added from inside the diary. */
export function AddFoodSheet({ open, date, slot: initialSlot, onClose }: AddFoodSheetProps) {
  const [tab, setTab] = useState<Tab>('search');
  const [slot, setSlot] = useState(initialSlot);
  const [message, setMessage] = useState<string | null>(null);
  const { addEntries } = useDiaryActions();
  const placement: Placement = { date, slot };

  const add = (entries: DiaryEntry[], what: string) => {
    addEntries.mutate(entries, {
      onSuccess: () => {
        setMessage(`Added ${what}.`);
      },
      onError: () => {
        setMessage('That didn’t save. Check your connection and try again.');
      },
    });
  };

  return (
    <Sheet open={open} title="Add to diary" onClose={onClose}>
      <div className="space-y-4">
        <SlotPicker value={slot} onChange={setSlot} />
        <div
          role="tablist"
          aria-label="Add from"
          className="grid grid-cols-4 rounded-control bg-sunken p-1"
        >
          {tabs.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => {
                setTab(id);
                setMessage(null);
              }}
              className={cn(
                'min-h-10 rounded-[0.65rem] px-1 text-sm font-semibold',
                tab === id ? 'bg-surface shadow-raised' : 'text-ink-muted',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <p role="status" className="min-h-5 text-sm font-medium text-protein">
          {message}
        </p>
        <div role="tabpanel" className="max-h-[50dvh] overflow-y-auto">
          {tab === 'search' ? <SearchTab placement={placement} onAdd={add} /> : null}
          {tab === 'recent' ? <RecentTab placement={placement} onAdd={add} /> : null}
          {tab === 'foods' ? <FoodsTab placement={placement} onAdd={add} /> : null}
          {tab === 'meals' ? (
            <MealsTab placement={placement} onAdd={add} onMessage={setMessage} />
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}

type AddHandler = (entries: DiaryEntry[], what: string) => void;

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="min-h-10 shrink-0 rounded-chip border border-line px-4 text-sm font-semibold hover:border-ink-muted"
    >
      Add
    </button>
  );
}

function ItemLine({
  name,
  detail,
  action,
}: {
  name: string;
  detail: string;
  action: React.ReactNode;
}) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="font-medium">{name}</p>
        <p className="figures text-sm text-ink-muted">{detail}</p>
      </div>
      {action}
    </li>
  );
}

function SearchTab({ placement, onAdd }: { placement: Placement; onAdd: AddHandler }) {
  const [text, setText] = useState('');
  const term = useDeferredValue(text.trim());
  const results = useQuery({
    queryKey: ['diary-search', term],
    enabled: term.length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('catalog_entries')
        .select(`${catalogServingColumns}, maker_name`)
        .ilike('search_text', `%${escapeLike(term.toLowerCase())}%`)
        .order('name')
        .limit(15);
      if (error) throw error;
      return data.flatMap((row) => {
        const serving = toCatalogServing(row);
        return serving ? [{ serving, maker: row.maker_name ?? '' }] : [];
      });
    },
  });

  return (
    <div>
      <label className="block text-sm font-medium">
        Find a meal, product or drink
        <input
          type="search"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
          className="mt-1 block h-11 w-full rounded-control border border-line bg-paper px-3 text-base font-normal"
        />
      </label>
      {term.length >= 2 && results.data?.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">
          Nothing matches. You can add it under My foods.
        </p>
      ) : null}
      <ul className="mt-2 divide-y divide-line">
        {(results.data ?? []).map(({ serving, maker }) => (
          <ItemLine
            key={serving.variantId}
            name={serving.itemName}
            detail={`${maker}, ${
              serving.perServing.energyKcal === null
                ? '— kcal'
                : `${formatNumber(serving.perServing.energyKcal)} kcal`
            } per ${serving.kind === 'menu' ? 'standard order' : 'serve'}`}
            action={
              <AddButton
                label={`Add ${serving.itemName}`}
                onClick={() => {
                  onAdd([entryFromServing(placement, serving, 1)], serving.itemName);
                }}
              />
            }
          />
        ))}
      </ul>
    </div>
  );
}

function RecentTab({ placement, onAdd }: { placement: Placement; onAdd: AddHandler }) {
  const recent = useRecentEntries();
  // One line per thing, however often it was logged.
  const seen = new Set<string>();
  const unique = (recent.data ?? []).filter((entry) => {
    const key = `${entry.itemName}|${entry.quantityDescription ?? ''}|${String(entry.quantity)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (recent.isSuccess && unique.length === 0) {
    return <p className="text-sm text-ink-muted">Things you log will show up here.</p>;
  }
  return (
    <ul className="divide-y divide-line">
      {unique.map((entry) => (
        <ItemLine
          key={entry.id}
          name={entry.itemName}
          detail={[
            entry.quantityDescription,
            entry.nutrients.energyKcal === null
              ? null
              : `${formatNumber(entry.nutrients.energyKcal)} kcal`,
          ]
            .filter(Boolean)
            .join(', ')}
          action={
            <AddButton
              label={`Add ${entry.itemName} again`}
              onClick={() => {
                onAdd([copyEntry(placement, entry)], entry.itemName);
              }}
            />
          }
        />
      ))}
    </ul>
  );
}

function FoodsTab({ placement, onAdd }: { placement: Placement; onAdd: AddHandler }) {
  const foods = useCustomFoods();
  const { saveCustomFood, deleteCustomFood } = useDiaryActions();
  const [creating, setCreating] = useState(false);

  if (creating) {
    return (
      <CustomFoodForm
        saving={saveCustomFood.isPending}
        onSave={(food) => {
          saveCustomFood.mutate(food, {
            onSuccess: () => {
              setCreating(false);
            },
          });
        }}
      />
    );
  }
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setCreating(true);
        }}
        className="text-sm font-semibold text-beetroot hover:underline"
      >
        New food
      </button>
      {foods.isSuccess && foods.data.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">
          Add foods that aren’t in MetriMunch, from their label.
        </p>
      ) : null}
      <ul className="mt-2 divide-y divide-line">
        {(foods.data ?? []).map((food) => (
          <ItemLine
            key={food.id}
            name={food.name}
            detail={`${food.servingDescription ?? `${formatNumber(food.servingQuantity)} ${food.servingUnit}`}, ${
              food.nutrients.energyKcal === null ? '—' : formatNumber(food.nutrients.energyKcal)
            } kcal`}
            action={
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-label={`Delete ${food.name}`}
                  onClick={() => {
                    deleteCustomFood.mutate(food.id);
                  }}
                  className="min-h-10 px-2 text-sm text-ink-muted hover:text-beetroot"
                >
                  Delete
                </button>
                <AddButton
                  label={`Add ${food.name}`}
                  onClick={() => {
                    onAdd([entryFromCustomFood(placement, food, 1)], food.name);
                  }}
                />
              </div>
            }
          />
        ))}
      </ul>
    </div>
  );
}

function MealsTab({
  placement,
  onAdd,
  onMessage,
}: {
  placement: Placement;
  onAdd: AddHandler;
  onMessage: (message: string) => void;
}) {
  const meals = useSavedMeals();
  const foods = useCustomFoods();
  const { deleteMeal } = useDiaryActions();
  const [busy, setBusy] = useState<string | null>(null);

  if (meals.isSuccess && meals.data.length === 0) {
    return (
      <p className="text-sm text-ink-muted">
        Save a meal from your diary (under each meal’s entries) to log it again in one go.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line">
      {(meals.data ?? []).map((meal) => (
        <ItemLine
          key={meal.id}
          name={meal.name}
          detail={meal.items.map((item) => item.itemName).join(', ')}
          action={
            <div className="flex gap-2">
              <button
                type="button"
                aria-label={`Delete ${meal.name}`}
                onClick={() => {
                  deleteMeal.mutate(meal.id);
                }}
                className="min-h-10 px-2 text-sm text-ink-muted hover:text-beetroot"
              >
                Delete
              </button>
              <AddButton
                label={`Add ${meal.name}`}
                onClick={() => {
                  setBusy(meal.id);
                  entriesForSavedMeal(placement, meal, foods.data ?? [])
                    .then(({ entries, skipped }) => {
                      if (entries.length > 0) onAdd(entries, meal.name);
                      if (skipped.length > 0) {
                        onMessage(`Couldn’t add ${skipped.join(', ')}: no longer available.`);
                      }
                    })
                    .catch(() => {
                      onMessage('That didn’t work. Check your connection and try again.');
                    })
                    .finally(() => {
                      setBusy(null);
                    });
                }}
              />
              {busy === meal.id ? <span className="sr-only">Adding…</span> : null}
            </div>
          }
        />
      ))}
    </ul>
  );
}
