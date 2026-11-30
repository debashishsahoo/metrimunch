import { describe, expect, it } from 'vitest';
import { buildMenuModel } from './menu';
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
