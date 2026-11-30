import { describe, expect, it } from 'vitest';
import { buildMenuModel, toMenuGroups } from './menu';
import { bowlDetail } from '@/features/menu-item/testFixtures';

const priceOf = (model: ReturnType<typeof buildMenuModel>, optionId: string) =>
  model.groups.flatMap((group) => group.options).find((option) => option.id === optionId)
    ?.priceCents;

describe('buildMenuModel', () => {
  it('uses the base and option prices recorded at the chosen place', () => {
    const model = buildMenuModel(bowlDetail(), 'suburb');
    expect(model.basePriceCents).toBe(1750);
    expect(priceOf(model, 'beef')).toBe(150);
  });

  it('never borrows an option price from another place', () => {
    // Extra chicken only has a city price, so at the suburb store it's unknown.
    const model = buildMenuModel(bowlDetail(), 'suburb');
    expect(priceOf(model, 'extra-chicken')).toBeNull();
  });

  it('has no prices at all when no place is chosen', () => {
    const model = buildMenuModel(bowlDetail(), null);
    expect(model.basePriceCents).toBeNull();
    expect(priceOf(model, 'beef')).toBeNull();
  });
});

describe('toMenuGroups', () => {
  const option = (id: string, status: 'active' | 'discontinued') => ({
    id,
    label: id,
    action: 'add' as const,
    is_default: false,
    max_quantity: 1,
    sort_order: 0,
    status,
  });

  it('hides options the restaurant no longer offers, and groups left empty', () => {
    const groups = toMenuGroups(
      [
        {
          id: 'g1',
          name: 'Sauces',
          min_select: 0,
          max_select: null,
          sort_order: 0,
          options: [option('mayo', 'active'), option('old', 'discontinued')],
        },
        {
          id: 'g2',
          name: 'Gone',
          min_select: 0,
          max_select: null,
          sort_order: 1,
          options: [option('x', 'discontinued')],
        },
      ],
      [],
      new Map(),
    );
    expect(groups.map((group) => group.name)).toEqual(['Sauces']);
    expect(groups[0]?.options.map((o) => o.id)).toEqual(['mayo']);
  });
});
