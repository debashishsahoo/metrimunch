import { mealSlots, slotLabels, type MealSlot } from '@/diary/model';
import { cn } from '@/lib/cn';

/** Which meal of the day something goes in. */
export function SlotPicker({
  value,
  onChange,
}: {
  value: MealSlot;
  onChange: (slot: MealSlot) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Meal" className="flex flex-wrap gap-2">
      {mealSlots.map((slot) => (
        <button
          key={slot}
          type="button"
          role="radio"
          aria-checked={value === slot}
          onClick={() => {
            onChange(slot);
          }}
          className={cn(
            'min-h-10 rounded-chip border px-4 text-sm font-semibold',
            value === slot
              ? 'border-beetroot bg-beetroot/10 text-beetroot'
              : 'border-line bg-surface hover:border-ink-muted',
          )}
        >
          {slotLabels[slot]}
        </button>
      ))}
    </div>
  );
}
