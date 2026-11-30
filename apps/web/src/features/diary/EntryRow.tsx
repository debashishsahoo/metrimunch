import { Minus, Plus, Trash2 } from 'lucide-react';
import { rescaleSnapshot } from '@metrimunch/core';
import type { DiaryEntry } from '@/diary/model';
import { formatCents, formatNumber } from '@/lib/format';

interface EntryRowProps {
  entry: DiaryEntry;
  onChange: (entry: DiaryEntry) => void;
  onDelete: () => void;
}

/** Half a serve at a time, down to half. */
const STEP = 0.5;

function withQuantity(entry: DiaryEntry, quantity: number): DiaryEntry {
  const scaled = rescaleSnapshot(
    {
      nutrients: entry.nutrients,
      priceCents: entry.priceCents,
      standardDrinks: entry.standardDrinks,
      status: entry.status,
      isComplete: entry.isComplete,
    },
    entry.quantity,
    quantity,
  );
  return {
    ...entry,
    quantity,
    // The old description ("455 g") no longer matches; say the count instead.
    quantityDescription: describeQuantity(entry, quantity),
    nutrients: scaled.nutrients,
    priceCents: scaled.priceCents,
    standardDrinks: scaled.standardDrinks,
  };
}

function describeQuantity(entry: DiaryEntry, quantity: number): string {
  if (entry.item?.kind === 'menu') return `× ${formatNumber(quantity, 1)}`;
  return quantity === 1 ? '1 serve' : `${formatNumber(quantity, 1)} serves`;
}

export function EntryRow({ entry, onChange, onDelete }: EntryRowProps) {
  const { energyKcal, proteinG } = entry.nutrients;
  // Minor gaps (fibre, say) show up as "at least" in the day's totals; here
  // only flag what changes the headline numbers.
  const headlineGap =
    !entry.isComplete && (energyKcal === null || proteinG === null || entry.item?.kind === 'menu');
  const note = headlineGap
    ? 'Some figures not published'
    : entry.status === 'estimated'
      ? 'Includes estimates'
      : entry.status === 'unverified'
        ? 'Your own entry'
        : null;

  return (
    <li className="flex items-start gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{entry.itemName}</p>
        <p className="figures text-sm text-ink-muted">
          {entry.quantityDescription ? `${entry.quantityDescription}, ` : ''}
          {energyKcal === null ? '— kcal' : `${formatNumber(energyKcal)} kcal`}
          {', '}
          {proteinG === null ? '— g protein' : `${formatNumber(proteinG, 1)} g protein`}
          {entry.priceCents !== null ? `, ${formatCents(entry.priceCents)}` : ''}
        </p>
        {note ? <p className="text-xs text-trust-estimated">{note}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label={`Less ${entry.itemName}`}
          disabled={entry.quantity <= STEP}
          onClick={() => {
            onChange(withQuantity(entry, entry.quantity - STEP));
          }}
          className="grid size-9 place-items-center rounded-full hover:bg-sunken disabled:opacity-40"
        >
          <Minus aria-hidden className="size-4" />
        </button>
        <button
          type="button"
          aria-label={`More ${entry.itemName}`}
          onClick={() => {
            onChange(withQuantity(entry, entry.quantity + STEP));
          }}
          className="grid size-9 place-items-center rounded-full hover:bg-sunken"
        >
          <Plus aria-hidden className="size-4" />
        </button>
        <button
          type="button"
          aria-label={`Remove ${entry.itemName}`}
          onClick={onDelete}
          className="grid size-9 place-items-center rounded-full text-ink-muted hover:bg-sunken hover:text-beetroot"
        >
          <Trash2 aria-hidden className="size-4" />
        </button>
      </div>
    </li>
  );
}
