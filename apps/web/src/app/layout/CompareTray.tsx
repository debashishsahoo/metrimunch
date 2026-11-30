import { Link, useLocation } from 'react-router';
import { Scale } from 'lucide-react';
import { useCompareList } from '@/catalog/compareList';

/** A small floating link to the comparison once something has been added. */
export function CompareTray() {
  const { ids } = useCompareList();
  const { pathname } = useLocation();
  if (ids.length === 0 || pathname === '/compare') return null;

  return (
    <Link
      to="/compare"
      className="fixed right-4 bottom-[calc(5rem+var(--order-bar-height,0px)+env(safe-area-inset-bottom))] z-40 inline-flex min-h-11 items-center gap-2 rounded-chip bg-ink px-4 text-sm font-semibold text-paper shadow-raised lg:bottom-6"
    >
      <Scale aria-hidden className="size-4" />
      Compare {ids.length}
    </Link>
  );
}
