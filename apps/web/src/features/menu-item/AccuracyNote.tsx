import type { CustomisedMeal } from '@metrimunch/core';
import { cn } from '@/lib/cn';

/** One sentence on how far to trust the totals for this order. */
export function AccuracyNote({ meal, className }: { meal: CustomisedMeal; className?: string }) {
  const { text, tone } = describe(meal);
  return <p className={cn('text-sm', tone, className)}>{text}</p>;
}

function describe(meal: CustomisedMeal): { text: string; tone: string } {
  if (!meal.anchor) {
    return { text: 'This item has no published nutrition.', tone: 'text-ink-muted' };
  }
  if (!meal.nutritionComplete) {
    return {
      text: 'Incomplete: some of your changes have no published nutrition, so they aren’t in these totals.',
      tone: 'text-trust-estimated font-medium',
    };
  }
  switch (meal.accuracy) {
    case 'official':
    case 'manually_verified':
      return { text: 'All figures are official.', tone: 'text-ink-muted' };
    case 'official_derived':
      return {
        text: 'Includes figures calculated exactly from official ones.',
        tone: 'text-ink-muted',
      };
    default:
      return {
        text: 'Includes estimates. See how we calculated this.',
        tone: 'text-trust-estimated font-medium',
      };
  }
}
