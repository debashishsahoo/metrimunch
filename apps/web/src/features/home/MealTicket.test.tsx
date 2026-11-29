import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MealTicket } from './MealTicket';
import type { FeaturedMeal } from './featuredMeal';

const bowl: FeaturedMeal = {
  itemName: 'Burrito Bowl',
  vendorName: 'Sample Burrito Bar',
  sizeLabel: 'Regular',
  isSample: true,
  energyKcal: 660,
  proteinG: 44,
  priceCents: 1690,
  priceSeenAt: '2026-11-29T00:00:00Z',
};

describe('MealTicket', () => {
  it('shows the key figures and protein per dollar', () => {
    render(<MealTicket meal={bowl} />);
    expect(screen.getByText('$16.90')).toBeInTheDocument();
    expect(screen.getByText('660')).toBeInTheDocument();
    expect(screen.getByText('2.6 g')).toBeInTheDocument();
  });

  it('labels sample data so it is never mistaken for verified data', () => {
    render(<MealTicket meal={bowl} />);
    expect(screen.getByText('Sample data')).toBeInTheDocument();
  });

  it('shows a dash and no value metric when the price is unknown', () => {
    render(<MealTicket meal={{ ...bowl, priceCents: null, isSample: false }} />);
    expect(screen.getByText('Not available')).toBeInTheDocument();
    expect(screen.queryByText('Sample data')).not.toBeInTheDocument();
  });
});
