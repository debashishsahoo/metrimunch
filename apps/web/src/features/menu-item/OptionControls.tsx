import { Minus, Plus } from 'lucide-react';
import {
  isChooseOne,
  type MenuGroup,
  type MenuModel,
  type MenuOption,
  type Selection,
} from '@metrimunch/core';
import { cn } from '@/lib/cn';
import { effectOf } from './effects';

interface OptionControlsProps {
  model: MenuModel;
  selection: Selection;
  onChoose: (optionId: string) => void;
  onQuantity: (optionId: string, quantity: number) => void;
}

/** Every change the restaurant allows, as controls, each showing what it does. */
export function OptionControls({ model, selection, onChoose, onQuantity }: OptionControlsProps) {
  return (
    <div className="space-y-6">
      {model.groups.map((group) =>
        isChooseOne(group) ? (
          <ChooseOne
            key={group.id}
            group={group}
            model={model}
            selection={selection}
            onChoose={onChoose}
          />
        ) : (
          <Multi
            key={group.id}
            group={group}
            model={model}
            selection={selection}
            onQuantity={onQuantity}
          />
        ),
      )}
    </div>
  );
}

function ChooseOne({
  group,
  model,
  selection,
  onChoose,
}: {
  group: MenuGroup;
  model: MenuModel;
  selection: Selection;
  onChoose: (optionId: string) => void;
}) {
  return (
    <fieldset>
      <legend className="flex w-full items-baseline justify-between font-semibold">
        {group.name}
        <span className="text-sm font-normal text-ink-muted">Choose one</span>
      </legend>
      <div role="radiogroup" aria-label={group.name} className="mt-2 grid gap-2 sm:grid-cols-2">
        {group.options.map((option) => {
          const checked = (selection[option.id] ?? 0) > 0;
          const effect = option.isDefault ? null : effectOf(model, option.id, true);
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => {
                onChoose(option.id);
              }}
              className={cn(
                'min-h-14 rounded-control border px-3 py-2 text-left transition-colors',
                checked ? 'border-beetroot bg-beetroot/8' : 'border-line hover:border-ink-muted',
              )}
            >
              <span className="block font-medium">{option.label}</span>
              <span className="figures block text-xs text-ink-muted">
                {option.isDefault ? 'Standard' : <EffectText effect={effect} />}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function Multi({
  group,
  model,
  selection,
  onQuantity,
}: {
  group: MenuGroup;
  model: MenuModel;
  selection: Selection;
  onQuantity: (optionId: string, quantity: number) => void;
}) {
  return (
    <fieldset>
      <legend className="flex w-full items-baseline justify-between font-semibold">
        {group.name}
        <span className="text-sm font-normal text-ink-muted">Optional</span>
      </legend>
      <ul className="mt-1 divide-y divide-line">
        {group.options.map((option) => {
          const quantity = selection[option.id] ?? 0;
          const effect = effectOf(model, option.id, false);
          return (
            <li key={option.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="font-medium">{option.label}</p>
                <p className="figures text-xs text-ink-muted">
                  <EffectText effect={effect} />
                </p>
              </div>
              {option.maxQuantity > 1 ? (
                <Stepper
                  label={option.label}
                  quantity={quantity}
                  max={option.maxQuantity}
                  onChange={(next) => {
                    onQuantity(option.id, next);
                  }}
                />
              ) : (
                <button
                  type="button"
                  aria-pressed={quantity > 0}
                  aria-label={`${actionLabels[option.action][0]} ${option.label}`}
                  onClick={() => {
                    onQuantity(option.id, quantity > 0 ? 0 : 1);
                  }}
                  className={cn(
                    'min-h-10 shrink-0 rounded-chip border px-4 text-sm font-semibold transition-colors',
                    quantity > 0
                      ? 'border-beetroot bg-beetroot text-on-beetroot'
                      : 'border-line hover:border-ink-muted',
                  )}
                >
                  {actionLabels[option.action][quantity > 0 ? 1 : 0]}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/** Button text before and after choosing, matched to what the option does. */
const actionLabels: Record<MenuOption['action'], [string, string]> = {
  add: ['Add', 'Added'],
  remove: ['Remove', 'Removed'],
  swap: ['Swap', 'Swapped'],
  select: ['Choose', 'Chosen'],
};

function EffectText({ effect }: { effect: ReturnType<typeof effectOf> | null }) {
  if (effect === null) return null;
  return (
    <>
      {effect.nutrition ?? 'Nutrition not published'}
      {effect.price ? `, ${effect.price}` : ''}
      {effect.status === 'estimated' ? (
        <span className="text-trust-estimated">, estimated</span>
      ) : null}
    </>
  );
}

function Stepper({
  label,
  quantity,
  max,
  onChange,
}: {
  label: string;
  quantity: number;
  max: number;
  onChange: (quantity: number) => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1 rounded-chip border border-line p-1">
      <button
        type="button"
        aria-label={`One less ${label}`}
        disabled={quantity === 0}
        onClick={() => {
          onChange(quantity - 1);
        }}
        className="grid size-9 place-items-center rounded-full hover:bg-sunken disabled:opacity-40"
      >
        <Minus aria-hidden className="size-4" />
      </button>
      <span className="figures w-5 text-center font-semibold" aria-live="polite">
        {quantity}
      </span>
      <button
        type="button"
        aria-label={`One more ${label}`}
        disabled={quantity >= max}
        onClick={() => {
          onChange(quantity + 1);
        }}
        className="grid size-9 place-items-center rounded-full hover:bg-sunken disabled:opacity-40"
      >
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}
