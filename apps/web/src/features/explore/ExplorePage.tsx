import { Compass } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';

export function ExplorePage() {
  return (
    <>
      <PageHeader title="Explore">
        Restaurants, supermarket products and drinks, side by side.
      </PageHeader>
      <EmptyState icon={Compass} title="Nothing to browse yet">
        Menus and products appear here once their nutrition and prices have been checked against
        official sources.
      </EmptyState>
    </>
  );
}
