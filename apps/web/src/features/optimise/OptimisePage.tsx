import { Sparkles } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';

export function OptimisePage() {
  return (
    <>
      <PageHeader title="Optimise">
        Tell us a goal, like the most protein under 700 kcal, and we’ll find the best way to order
        it.
      </PageHeader>
      <EmptyState icon={Sparkles} title="The optimiser isn’t switched on yet">
        It needs verified ingredient and price data to give answers you can trust. It will appear
        here as soon as that data is in.
      </EmptyState>
    </>
  );
}
