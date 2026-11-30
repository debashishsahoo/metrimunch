import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useAuth } from '@/features/auth/useAuth';
import type { CustomFood, DiaryEntry, SavedMeal, Targets } from './model';
import { LocalDiaryStore } from './store/local';
import { RemoteDiaryStore } from './store/remote';
import type { DiaryStore } from './store/types';

/** One device store for the whole app, so there's a single IndexedDB connection. */
export const guestStore = new LocalDiaryStore();

/** The guest store, or the account store once signed in. Null while the session is loading. */
export function useDiaryStore(): DiaryStore | null {
  const { session, isLoading } = useAuth();
  const userId = session?.user.id ?? null;
  return useMemo(() => {
    if (isLoading) return null;
    return userId ? new RemoteDiaryStore(userId) : guestStore;
  }, [isLoading, userId]);
}

const RECENT_LIMIT = 40;

/**
 * The guest diary lives on the device, so it works with no connection. An
 * account's diary waits while offline and sends its changes on reconnect.
 */
function networkModeFor(store: DiaryStore | null): 'always' | 'online' {
  return store?.owner === 'guest' ? 'always' : 'online';
}

export function useDay(date: string) {
  const store = useDiaryStore();
  return useQuery({
    queryKey: ['diary', store?.owner, 'day', date],
    queryFn: () => (store ? store.entriesOn(date) : []),
    enabled: store !== null,
    networkMode: networkModeFor(store),
  });
}

export function useRecentEntries() {
  const store = useDiaryStore();
  return useQuery({
    queryKey: ['diary', store?.owner, 'recent'],
    queryFn: () => (store ? store.recentEntries(RECENT_LIMIT) : []),
    enabled: store !== null,
    networkMode: networkModeFor(store),
  });
}

export function useCustomFoods() {
  const store = useDiaryStore();
  return useQuery({
    queryKey: ['diary', store?.owner, 'custom-foods'],
    queryFn: () => (store ? store.customFoods() : []),
    enabled: store !== null,
    networkMode: networkModeFor(store),
  });
}

export function useSavedMeals() {
  const store = useDiaryStore();
  return useQuery({
    queryKey: ['diary', store?.owner, 'saved-meals'],
    queryFn: () => (store ? store.savedMeals() : []),
    enabled: store !== null,
    networkMode: networkModeFor(store),
  });
}

export function useTargets() {
  const store = useDiaryStore();
  return useQuery({
    queryKey: ['diary', store?.owner, 'targets'],
    queryFn: () => (store ? store.targets() : []),
    enabled: store !== null,
    networkMode: networkModeFor(store),
  });
}

/**
 * Every change to the diary. Each one refreshes the diary's cached reads
 * afterwards; the data is small, so refreshing it all keeps this simple.
 */
export function useDiaryActions() {
  const store = useDiaryStore();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['diary'] });
  const action = <T>(run: (store: DiaryStore, value: T) => Promise<void>) => ({
    mutationFn: (value: T) => {
      if (!store) throw new Error('The diary is still loading.');
      return run(store, value);
    },
    onSettled: refresh,
    networkMode: networkModeFor(store),
  });

  return {
    ready: store !== null,
    isGuest: store?.owner === 'guest',
    addEntries: useMutation(action<DiaryEntry[]>((s, entries) => s.addEntries(entries))),
    updateEntry: useMutation(action<DiaryEntry>((s, entry) => s.updateEntry(entry))),
    deleteEntry: useMutation(action<string>((s, id) => s.deleteEntry(id))),
    saveCustomFood: useMutation(action<CustomFood>((s, food) => s.saveCustomFood(food))),
    deleteCustomFood: useMutation(action<string>((s, id) => s.deleteCustomFood(id))),
    saveMeal: useMutation(action<SavedMeal>((s, meal) => s.saveMeal(meal))),
    deleteMeal: useMutation(action<string>((s, id) => s.deleteMeal(id))),
    saveTargets: useMutation(action<Targets>((s, targets) => s.saveTargets(targets))),
  };
}
