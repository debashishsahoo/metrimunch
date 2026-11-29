import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  children?: ReactNode;
}

export function PageHeader({ title, children }: PageHeaderProps) {
  return (
    <header className="mb-6 lg:mb-8">
      <h1 className="text-3xl font-extrabold tracking-[-0.03em] lg:text-4xl">{title}</h1>
      {children ? <p className="mt-2 max-w-prose text-ink-muted">{children}</p> : null}
    </header>
  );
}
