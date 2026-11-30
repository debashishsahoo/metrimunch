import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SourceCitation } from './SourceCitation';

describe('SourceCitation', () => {
  it('links to the original and shows the credit its licence asks for', () => {
    render(
      <SourceCitation
        document={{
          title: 'Test Dairy Greek Yoghurt on Open Food Facts',
          url: 'https://world.openfoodfacts.org/product/9300000000017',
          effectiveDate: null,
          retrievedAt: '2026-11-30T00:00:00Z',
          sourceName: 'Open Food Facts',
          attribution: 'Data from Open Food Facts contributors, available under the ODbL.',
        }}
      />,
    );
    expect(screen.getByRole('link', { name: /Test Dairy Greek Yoghurt/ })).toHaveAttribute(
      'href',
      'https://world.openfoodfacts.org/product/9300000000017',
    );
    expect(screen.getByText(/available under the ODbL/)).toBeInTheDocument();
  });
});
