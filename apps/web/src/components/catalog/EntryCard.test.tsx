import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { CatalogEntry } from '@/catalog/types';
import { EntryCard } from './EntryCard';

const barPack: CatalogEntry = {
  id: 'bar-4-pack',
  kind: 'grocery',
  href: '/product/sample-protein-bar-4x60g',
  name: 'Protein Bar Peanut Caramel',
  detail: '4 × 60 g',
  makerName: 'Sample Bar Co',
  categoryName: 'Protein bars',
  isSample: true,
  servingQuantity: 60,
  servingUnit: 'g',
  energyKcal: 236.4,
  proteinG: 19.8,
  nutritionStatus: 'official',
  nutritionIsScaled: true,
  priceCents: 1200,
  pricePerServingCents: 300,
  priceLocationName: 'Sample Grocer Carlton',
  priceStatus: 'manually_collected',
  priceSeenAt: '2026-11-29T00:00:00Z',
  proteinPerDollar: 6.6,
  unitPriceCents: 500,
  unitPriceMeasure: 'g',
  standardDrinks: null,
};

function renderCard(entry: CatalogEntry) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <EntryCard entry={entry} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('EntryCard', () => {
  it('shows the per-serve price of a multipack and the serving it is based on', () => {
    renderCard(barPack);
    expect(screen.getByText('$3.00')).toBeInTheDocument();
    expect(screen.getByText('per serve')).toBeInTheDocument();
    expect(screen.getByText('Figures per 60 g serve')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/product/sample-protein-bar-4x60g');
  });

  it('shows standard drinks instead of protein per dollar for alcohol', () => {
    renderCard({ ...barPack, kind: 'alcohol', standardDrinks: 1.4, proteinPerDollar: 0.3 });
    expect(screen.getByText('Standard drinks')).toBeInTheDocument();
    expect(screen.getByText('1.4')).toBeInTheDocument();
    expect(screen.queryByText('Protein per $')).not.toBeInTheDocument();
  });

  it('says when there is no price and leaves missing figures as dashes', () => {
    renderCard({
      ...barPack,
      priceCents: null,
      pricePerServingCents: null,
      energyKcal: null,
      proteinPerDollar: null,
    });
    expect(screen.getByText('No price yet')).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(2);
  });
});
