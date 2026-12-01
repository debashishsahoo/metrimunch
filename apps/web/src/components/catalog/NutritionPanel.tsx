import type { NutrientKey, Nutrients } from '@metrimunch/core';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/cn';

/**
 * Laid out like the nutrition information panel on Australian packaging, so
 * it reads the way people already expect: per serve and per 100 g or ml.
 */

interface Row {
  label: string;
  key: NutrientKey;
  unit: string;
  digits: number;
  indent?: boolean;
  tone?: string;
}

const rows: Row[] = [
  { label: 'Energy', key: 'energyKj', unit: 'kJ', digits: 0, tone: 'text-energy' },
  { label: 'Energy', key: 'energyKcal', unit: 'kcal', digits: 0, tone: 'text-energy' },
  { label: 'Protein', key: 'proteinG', unit: 'g', digits: 1, tone: 'text-protein' },
  { label: 'Fat, total', key: 'fatTotalG', unit: 'g', digits: 1 },
  { label: 'saturated', key: 'fatSaturatedG', unit: 'g', digits: 1, indent: true },
  { label: 'Carbohydrate', key: 'carbohydrateG', unit: 'g', digits: 1 },
  { label: 'sugars', key: 'sugarsG', unit: 'g', digits: 1, indent: true },
  { label: 'Dietary fibre', key: 'fibreG', unit: 'g', digits: 1 },
  { label: 'Sodium', key: 'sodiumMg', unit: 'mg', digits: 0 },
];

interface NutritionPanelProps {
  perServing: Nutrients | null;
  servingLabel: string;
  per100: Nutrients | null;
  per100Label: string;
}

export function NutritionPanel({
  perServing,
  servingLabel,
  per100,
  per100Label,
}: NutritionPanelProps) {
  return (
    <table className="figures w-full text-sm">
      <caption className="sr-only">Nutrition information</caption>
      <thead>
        <tr className="border-b-2 border-ink text-left">
          <th scope="col" className="py-2 font-semibold">
            <span className="sr-only">Nutrient</span>
          </th>
          <th scope="col" className="py-2 text-right font-semibold">
            {servingLabel}
          </th>
          <th scope="col" className="py-2 pl-4 text-right font-semibold">
            {per100Label}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="border-b border-line last:border-b-0">
            <th
              scope="row"
              className={cn(
                'py-2 text-left font-medium',
                row.indent && 'pl-4 font-normal text-ink-muted',
              )}
            >
              {row.label}
            </th>
            <Cell nutrients={perServing} row={row} />
            <Cell nutrients={per100} row={row} className="pl-4" />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Cell({
  nutrients,
  row,
  className,
}: {
  nutrients: Nutrients | null;
  row: Row;
  className?: string;
}) {
  const value = nutrients?.[row.key] ?? null;
  return (
    <td className={cn('py-2 text-right', className)}>
      {value === null ? (
        <span className="text-ink-muted" title="Not published by the source">
          —
        </span>
      ) : (
        <span className={cn('font-semibold', row.tone)}>
          {formatNumber(value, row.digits)} {row.unit}
        </span>
      )}
    </td>
  );
}
