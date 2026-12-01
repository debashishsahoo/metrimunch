import { describe, expect, it } from 'vitest';
import { changeText } from './changeText';

describe('changeText', () => {
  it('words each kind of change the way you would say it when ordering', () => {
    expect(changeText({ kind: 'swapped', group: 'Filling', from: 'Chicken', to: 'Beef' })).toBe(
      'Beef instead of Chicken',
    );
    expect(changeText({ kind: 'added', label: 'Extra Chicken', quantity: 2, action: 'add' })).toBe(
      'Add Extra Chicken × 2',
    );
    expect(changeText({ kind: 'removed', label: 'White Rice', action: 'remove' })).toBe(
      'Leave out White Rice',
    );
  });

  it('does not put "Add" in front of options already named as an action', () => {
    expect(changeText({ kind: 'added', label: 'No rice', quantity: 1, action: 'remove' })).toBe(
      'No rice',
    );
    expect(
      changeText({
        kind: 'added',
        label: 'Swap White Rice for Brown Rice',
        quantity: 1,
        action: 'swap',
      }),
    ).toBe('Swap White Rice for Brown Rice');
  });
});
