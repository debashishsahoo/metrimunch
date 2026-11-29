import { Search } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';

export function SearchPage() {
  return (
    <>
      <PageHeader title="Search" />
      <EmptyState icon={Search} title="Search is on its way">
        Soon you’ll be able to search every meal, product and drink by name, brand or nutrient.
      </EmptyState>
    </>
  );
}
