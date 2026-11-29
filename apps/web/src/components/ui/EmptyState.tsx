import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, children, action }: EmptyStateProps) {
  return (
    <section className="rounded-card border border-dashed border-line bg-surface/60 px-6 py-10 text-center">
      <Icon aria-hidden className="mx-auto size-8 text-ink-muted" strokeWidth={1.6} />
      <h2 className="mt-4 text-lg font-bold tracking-tight">{title}</h2>
      <div className="mx-auto mt-2 max-w-sm text-ink-muted">{children}</div>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </section>
  );
}
