import { useState } from 'react';
import { Link } from 'react-router';
import { BookPlus, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { describeDay, today } from '@/diary/dates';
import { useDiaryActions } from '@/diary/hooks';
import { slotForTime, type Placement } from '@/diary/logging';
import { slotLabels, type DiaryEntry, type MealSlot } from '@/diary/model';
import { SlotPicker } from './SlotPicker';

interface AddToDiaryProps {
  /** What will be logged, e.g. "Burrito Bowl, customised". */
  summary: string;
  /** Builds the entry when someone confirms, so it reflects the page as it is then. */
  build: (placement: Placement) => DiaryEntry;
  disabled?: boolean;
  /** Where it goes unless the person picks otherwise; drinks default to Drinks. */
  defaultSlot?: MealSlot;
}

/** Logs what's on the page to the diary, in a meal of the person's choosing. */
export function AddToDiary({ summary, build, disabled = false, defaultSlot }: AddToDiaryProps) {
  const { addEntries, isGuest } = useDiaryActions();
  const [open, setOpen] = useState(false);
  const [slot, setSlot] = useState<MealSlot>(() => defaultSlot ?? slotForTime());
  const [date, setDate] = useState(today);
  const [added, setAdded] = useState<Placement | null>(null);

  return (
    <>
      {added ? (
        <p
          role="status"
          className="inline-flex items-center gap-2 text-sm font-semibold text-protein"
        >
          <Check aria-hidden className="size-4" />
          Added to {slotLabels[added.slot].toLowerCase()}, {describeDay(added.date).toLowerCase()}.{' '}
          <Link to={`/diary?date=${added.date}`} className="text-beetroot hover:underline">
            View diary
          </Link>
          <button
            type="button"
            onClick={() => {
              setAdded(null);
              setOpen(true);
            }}
            className="text-ink-muted hover:text-ink hover:underline"
          >
            Add again
          </button>
        </p>
      ) : (
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => {
            setOpen(true);
          }}
        >
          <BookPlus aria-hidden className="size-4" />
          Add to diary
        </Button>
      )}

      <Sheet
        open={open}
        title="Add to diary"
        onClose={() => {
          setOpen(false);
        }}
      >
        <p className="mb-4 font-medium">{summary}</p>
        <div className="space-y-4">
          <SlotPicker value={slot} onChange={setSlot} />
          <label className="block text-sm font-medium">
            Day
            <input
              type="date"
              value={date}
              required
              onChange={(event) => {
                if (event.target.value) setDate(event.target.value);
              }}
              className="mt-1 block h-11 w-full rounded-control border border-line bg-paper px-3 text-base font-normal"
            />
          </label>
          {isGuest ? (
            <p className="text-sm text-ink-muted">
              Saved on this device. Sign in to keep your diary across devices.
            </p>
          ) : null}
          {addEntries.isError ? (
            <p role="alert" className="text-sm font-medium text-beetroot">
              That didn’t save. Check your connection and try again.
            </p>
          ) : null}
          <Button
            className="w-full"
            disabled={addEntries.isPending}
            onClick={() => {
              const placement = { date, slot };
              addEntries.mutate([build(placement)], {
                onSuccess: () => {
                  setAdded(placement);
                  setOpen(false);
                },
              });
            }}
          >
            Add to {slotLabels[slot].toLowerCase()}
          </Button>
        </div>
      </Sheet>
    </>
  );
}
