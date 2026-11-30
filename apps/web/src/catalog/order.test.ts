import { defaultSelection, setQuantity } from '@metrimunch/core';
import { describe, expect, it } from 'vitest';
import { bowlDetail } from '@/features/menu-item/testFixtures';
import { buildMenuModel } from './menu';
import { orderFromParam, orderParam } from './order';

const model = buildMenuModel(bowlDetail(), 'city');

describe('order links', () => {
  it('reads back the order it wrote', () => {
    const order = setQuantity(defaultSelection(model), 'extra-chicken', 2);
    expect(orderFromParam(model, orderParam(order))).toEqual(order);
  });

  it('refuses orders the restaurant would not accept', () => {
    expect(orderFromParam(model, 'chicken:1,beef:1')).toBeNull();
    expect(orderFromParam(model, 'chicken:1,extra-chicken:9')).toBeNull();
    expect(orderFromParam(model, 'nonsense')).toBeNull();
    expect(orderFromParam(model, null)).toBeNull();
  });
});
