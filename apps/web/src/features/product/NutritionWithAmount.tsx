import { useState } from 'react';
import { nutrientsForAmount, type Amount } from '@metrimunch/core';
import { NutritionPanel } from '@/components/catalog/NutritionPanel';
import { formatNumber, formatQuantity } from '@/lib/format';
import type { ProductDetail } from './api';

/** The nutrition panel, with its first column scaled to however much you had. */
export function NutritionWithAmount({ detail }: { detail: ProductDetail }) {
  const [amount, setAmount] = useState<Amount>({ serves: 1 });
  const serving =
    detail.servingQuantity !== null && detail.servingUnit !== null
      ? { quantity: detail.servingQuantity, unit: detail.servingUnit }
      : null;
  const measuredIn = serving && serving.unit !== 'each' ? serving.unit : null;

  const scaled = detail.perServing ? nutrientsForAmount(detail.perServing, serving, amount) : null;
  const label =
    'serves' in amount
      ? amount.serves === 1
        ? 'Per serve'
        : `For ${formatNumber(amount.serves, 2)} serves`
      : `For ${formatQuantity(amount.quantity, amount.unit)}`;

  return (
    <>
      <fieldset className="mb-4 flex items-end gap-3">
        <legend className="sr-only">How much</legend>
        <label className="text-sm font-semibold">
          How much
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step={'serves' in amount ? '0.5' : '10'}
            value={'serves' in amount ? amount.serves : amount.quantity}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (!Number.isFinite(value) || value < 0) return;
              setAmount(
                'serves' in amount ? { serves: value } : { quantity: value, unit: amount.unit },
              );
            }}
            className="mt-1 block h-11 w-24 rounded-control border border-line bg-paper px-3 text-base font-normal"
          />
        </label>
        <select
          aria-label="Unit"
          value={'serves' in amount ? 'serves' : amount.unit}
          onChange={(event) => {
            const unit = event.target.value;
            setAmount(
              unit === 'serves' || !serving
                ? { serves: 1 }
                : { quantity: serving.quantity, unit: unit as 'g' | 'ml' },
            );
          }}
          className="h-11 min-w-0 flex-1 rounded-control border border-line bg-paper px-3 sm:max-w-64"
        >
          <option value="serves">
            {serving ? `serves (${formatQuantity(serving.quantity, serving.unit)} each)` : 'serves'}
          </option>
          {measuredIn ? <option value={measuredIn}>{measuredIn}</option> : null}
        </select>
      </fieldset>
      <NutritionPanel
        perServing={scaled}
        servingLabel={label}
        per100={detail.per100}
        per100Label={`Per 100 ${detail.per100Unit}`}
      />
    </>
  );
}
