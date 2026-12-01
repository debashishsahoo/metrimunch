import { useQuery } from '@tanstack/react-query';
import { fetchAllMenuItems, type LoadedMenuItem } from '@/catalog/menuLoader';

export type OptimisableItem = LoadedMenuItem;

export function useOptimisableItems() {
  return useQuery({
    queryKey: ['optimisable-items'],
    queryFn: fetchAllMenuItems,
    // Menus change monthly at most; don't refetch while someone is adjusting a goal.
    staleTime: 10 * 60 * 1000,
  });
}
