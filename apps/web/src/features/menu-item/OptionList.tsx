import { verificationPresentation } from '@/catalog/verification';
import { formatCents, formatNumber } from '@/lib/format';
import type { MenuGroup, MenuOption } from './api';

function choiceHint(group: MenuGroup): string {
  if (group.minSelect === 1 && group.maxSelect === 1) return 'Choose one';
  if (group.minSelect === 0 && group.maxSelect === null) return 'Optional';
  if (group.maxSelect === null) return `Choose at least ${String(group.minSelect)}`;
  return `Choose up to ${String(group.maxSelect)}`;
}

function signed(value: number, digits: number, unit: string): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${formatNumber(Math.abs(value), digits)} ${unit}`;
}

/** Lists every change the restaurant allows, with what it does to energy, protein and price. */
export function OptionList({ groups }: { groups: MenuGroup[] }) {
  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <div key={group.id}>
          <h3 className="flex items-baseline justify-between gap-3 font-semibold">
            {group.name}
            <span className="text-sm font-normal text-ink-muted">{choiceHint(group)}</span>
          </h3>
          <ul className="mt-2 divide-y divide-line">
            {group.options.map((option) => (
              <OptionRow key={option.id} option={option} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function OptionRow({ option }: { option: MenuOption }) {
  const effects: string[] = [];
  if (option.delta?.energyKcal != null) effects.push(signed(option.delta.energyKcal, 0, 'kcal'));
  if (option.delta?.proteinG != null) effects.push(signed(option.delta.proteinG, 1, 'g protein'));

  return (
    <li className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="font-medium">
          {option.label}
          {option.isDefault ? (
            <span className="ml-2 text-sm font-normal text-ink-muted">Standard</span>
          ) : null}
        </p>
        <p className="figures text-sm text-ink-muted">
          {effects.length > 0
            ? effects.join(', ')
            : option.isDefault && option.action === 'select'
              ? 'Included as standard'
              : 'Nutrition change not calculated yet'}
          {option.deltaStatus && option.deltaStatus !== 'official' ? (
            <span className="ml-2 font-medium text-trust-estimated">
              {verificationPresentation[option.deltaStatus].label}
            </span>
          ) : null}
        </p>
      </div>
      <p className="figures shrink-0 font-semibold">
        {option.priceCents === null ? (
          <span className="text-sm font-normal text-ink-muted">No price</span>
        ) : option.priceCents === 0 ? (
          <span className="text-sm font-normal text-ink-muted">Free</span>
        ) : option.priceCents < 0 ? (
          `−${formatCents(-option.priceCents)}`
        ) : (
          `+${formatCents(option.priceCents)}`
        )}
      </p>
    </li>
  );
}
