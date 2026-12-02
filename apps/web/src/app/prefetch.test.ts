import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { prefetchPage } from './prefetch';

vi.mock('@/features/restaurants/api', () => ({
  restaurantMenuQuery: (vendorSlug: string) => ({
    queryKey: ['restaurant-menu', vendorSlug],
    queryFn: () => Promise.resolve({ vendorSlug }),
  }),
}));
vi.mock('@/features/restaurants/RestaurantMenuPage', () => ({}));
vi.mock('@/features/menu-item/api', () => ({
  menuItemQuery: (vendorSlug: string, itemSlug: string, size: string | null) => ({
    queryKey: ['menu-item', vendorSlug, itemSlug, size],
    queryFn: () => Promise.resolve({ itemSlug }),
  }),
}));
vi.mock('@/features/menu-item/MenuItemPage', () => ({}));

describe('prefetchPage', () => {
  it('loads the data a restaurant menu or menu item page will ask for', async () => {
    const client = new QueryClient();
    prefetchPage(client, '/restaurants/guzman-y-gomez');
    prefetchPage(client, '/menu/guzman-y-gomez/bowl');

    await vi.waitFor(() => {
      expect(client.getQueryData(['restaurant-menu', 'guzman-y-gomez'])).toEqual({
        vendorSlug: 'guzman-y-gomez',
      });
      expect(client.getQueryData(['menu-item', 'guzman-y-gomez', 'bowl', null])).toEqual({
        itemSlug: 'bowl',
      });
    });
  });

  it('does nothing for pages it has no loader for', () => {
    const client = new QueryClient();
    prefetchPage(client, '/product/some-yoghurt');
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });
});
