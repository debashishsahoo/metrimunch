import { fireEvent, render, screen } from '@testing-library/react';
import { defaultSelection } from '@metrimunch/core';
import { describe, expect, it, vi } from 'vitest';
import { buildMenuModel } from '@/catalog/menu';
import { OptionControls } from './OptionControls';
import { bowlDetail } from './testFixtures';

function setup() {
  const model = buildMenuModel(bowlDetail(), 'city');
  const onChoose = vi.fn();
  const onQuantity = vi.fn();
  render(
    <OptionControls
      model={model}
      selection={{ ...defaultSelection(model), 'extra-chicken': 1 }}
      onChoose={onChoose}
      onQuantity={onQuantity}
    />,
  );
  return { onChoose, onQuantity };
}

describe('OptionControls', () => {
  it('marks the chosen filling and shows what switching would change', () => {
    setup();
    expect(screen.getByRole('radio', { name: /Grilled Chicken/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Ground Beef/ })).toHaveTextContent(
      '+55 kcal, −11.6 g protein, +$1.00',
    );
  });

  it('says plainly when an option has no published nutrition', () => {
    setup();
    expect(screen.getByText('Nutrition not published, +$0.50')).toBeInTheDocument();
  });

  it('reports choices and quantity changes', () => {
    const { onChoose, onQuantity } = setup();
    fireEvent.click(screen.getByRole('radio', { name: /Ground Beef/ }));
    expect(onChoose).toHaveBeenCalledWith('beef');

    fireEvent.click(screen.getByRole('button', { name: 'One more Extra Grilled Chicken' }));
    expect(onQuantity).toHaveBeenCalledWith('extra-chicken', 2);

    fireEvent.click(screen.getByRole('button', { name: 'Add Mystery Sauce' }));
    expect(onQuantity).toHaveBeenCalledWith('mystery-sauce', 1);
  });
});
