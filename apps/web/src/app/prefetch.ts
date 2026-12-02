import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { matchPath } from 'react-router';

/**
 * Starts loading a page's code and data as soon as someone shows they're about
 * to open it (pointer over the link, focus, or the start of a tap), so it's
 * usually ready by the time the click lands. The loaders are imported on demand
 * to keep them out of the first download.
 */
const pages: {
  pattern: string;
  load: (client: QueryClient, params: Params) => Promise<unknown>;
}[] = [
  {
    pattern: '/restaurants/:vendorSlug',
    load: async (client, { vendorSlug = '' }) => {
      const [{ restaurantMenuQuery }] = await Promise.all([
        import('@/features/restaurants/api'),
        import('@/features/restaurants/RestaurantMenuPage'),
      ]);
      return client.query(restaurantMenuQuery(vendorSlug));
    },
  },
  {
    pattern: '/menu/:vendorSlug/:itemSlug',
    load: async (client, { vendorSlug = '', itemSlug = '' }) => {
      const [{ menuItemQuery }] = await Promise.all([
        import('@/features/menu-item/api'),
        import('@/features/menu-item/MenuItemPage'),
      ]);
      return client.query(menuItemQuery(vendorSlug, itemSlug, null));
    },
  },
];

type Params = Partial<Record<string, string>>;

export function prefetchPage(client: QueryClient, href: string): void {
  for (const page of pages) {
    const match = matchPath(page.pattern, href);
    if (match) {
      // A failed prefetch costs nothing: the page loads as usual when opened.
      page.load(client, match.params).catch(() => undefined);
      return;
    }
  }
}

/** Props for a link that should prefetch the page it goes to. */
export function usePrefetch(href: string) {
  const client = useQueryClient();
  const start = () => {
    prefetchPage(client, href);
  };
  return { onPointerEnter: start, onFocus: start, onTouchStart: start };
}
