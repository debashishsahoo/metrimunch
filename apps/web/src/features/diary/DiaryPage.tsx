import { BookOpen } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';

export function DiaryPage() {
  return (
    <>
      <PageHeader title="Diary">Everything you eat and drink today, and how it adds up.</PageHeader>
      <EmptyState icon={BookOpen} title="Your diary is empty">
        Logging meals, groceries and drinks is coming next. You won’t need an account to start.
      </EmptyState>
    </>
  );
}
