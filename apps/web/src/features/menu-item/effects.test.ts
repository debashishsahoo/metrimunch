import { describe, expect, it } from 'vitest';
import { effectOf } from './effects';
import { buildMenuModel } from '@/catalog/menu';
import { bowlDetail } from './testFixtures';

const model = buildMenuModel(bowlDetail(), 'city');

describe('effectOf', () => {
  it('describes a filling swap using the two published builds', () => {
    expect(effectOf(model, 'beef', true)).toEqual({
      nutrition: '+55 kcal, −11.6 g protein',
      price: '+$1.00',
      status: 'official',
    });
  });

  it('describes adding one extra', () => {
    expect(effectOf(model, 'extra-chicken', false)).toEqual({
      nutrition: '+144 kcal, +27.2 g protein',
      price: '+$4.50',
      status: 'official',
    });
  });

  it('shows the price but no nutrition when the change is not published', () => {
    const effect = effectOf(model, 'mystery-sauce', false);
    expect(effect.nutrition).toBeNull();
    expect(effect.price).toBe('+$0.50');
    expect(effect.status).toBe('unavailable');
  });

  it('says a standard choice costs nothing extra', () => {
    expect(effectOf(model, 'chicken', true).price).toBe('No charge');
  });
});
