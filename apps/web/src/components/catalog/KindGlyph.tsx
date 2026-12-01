import { Beer, ShoppingBasket, UtensilsCrossed } from 'lucide-react';
import type { CatalogKind } from '@/catalog/filters';
import { cn } from '@/lib/cn';

/**
 * We don't use product photography (it belongs to the brands), so each entry
 * gets a simple glyph for what kind of thing it is.
 */
const glyphs = {
  restaurant: { Icon: UtensilsCrossed, tone: 'bg-beetroot/10 text-beetroot' },
  grocery: { Icon: ShoppingBasket, tone: 'bg-protein/10 text-protein' },
  alcohol: { Icon: Beer, tone: 'bg-energy/12 text-energy' },
} satisfies Record<CatalogKind, unknown>;

export function KindGlyph({ kind, className }: { kind: CatalogKind; className?: string }) {
  const { Icon, tone } = glyphs[kind];
  return (
    <span
      aria-hidden
      className={cn('grid size-11 shrink-0 place-items-center rounded-control', tone, className)}
    >
      <Icon className="size-5" strokeWidth={1.8} />
    </span>
  );
}
