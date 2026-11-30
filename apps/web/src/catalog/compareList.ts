import { useCallback, useSyncExternalStore } from 'react';

/**
 * The items someone has picked to compare, kept on this device only. It's a
 * convenience, so if storage is unavailable (private browsing, blocked site
 * data) the list simply lives for the page session.
 */

export const MAX_COMPARED = 4;
const STORAGE_KEY = 'metrimunch.compare';
// Catalog entry ids are UUIDs; anything else in storage is ignored rather than sent to the API.
const ENTRY_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let memory: string[] = read();
const listeners = new Set<() => void>();

function read(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed
          .filter((id): id is string => typeof id === 'string' && ENTRY_ID.test(id))
          .slice(0, MAX_COMPARED)
      : [];
  } catch {
    return [];
  }
}

function write(ids: string[]): void {
  memory = ids;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Storage unavailable: keep the in-memory list.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Another tab changed the list: pick up its version so this tab doesn't overwrite it.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  memory = read();
  for (const listener of listeners) listener();
});

export function useCompareList() {
  const ids = useSyncExternalStore(subscribe, () => memory);

  const toggle = useCallback((id: string) => {
    if (memory.includes(id)) write(memory.filter((existing) => existing !== id));
    else if (memory.length < MAX_COMPARED) write([...memory, id]);
  }, []);
  const remove = useCallback((id: string) => {
    write(memory.filter((existing) => existing !== id));
  }, []);
  const clear = useCallback(() => {
    write([]);
  }, []);
  /** Drops ids that no longer match anything in the catalog. */
  const keepOnly = useCallback((found: string[]) => {
    const kept = memory.filter((id) => found.includes(id));
    if (kept.length !== memory.length) write(kept);
  }, []);

  return { ids, toggle, remove, clear, keepOnly, isFull: ids.length >= MAX_COMPARED };
}
