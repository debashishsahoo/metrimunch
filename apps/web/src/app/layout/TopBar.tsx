import { Link } from 'react-router';
import { Search } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { brand } from '@/config/brand';

export function TopBar() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/90 pt-[env(safe-area-inset-top)] backdrop-blur lg:border-none lg:bg-transparent">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6 lg:h-20 lg:px-10">
        <Link
          to="/"
          aria-label={`${brand.name} home`}
          className="shrink-0 rounded-control lg:hidden"
        >
          <Logo className="[&_span]:text-lg" />
        </Link>
        <Link
          to="/explore?focus=search"
          className="ml-auto flex h-10 min-w-0 flex-1 items-center gap-2 rounded-chip border border-line bg-surface px-4 text-sm text-ink-muted transition-colors hover:border-ink-muted sm:max-w-sm lg:ml-0 lg:h-12 lg:max-w-lg lg:text-base"
        >
          <Search aria-hidden className="size-4 shrink-0 lg:size-5" />
          <span className="truncate">
            Search<span className="hidden sm:inline"> meals, groceries and drinks</span>
          </span>
        </Link>
      </div>
    </header>
  );
}
