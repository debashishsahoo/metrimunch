import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The list is read from storage when the module loads, so each test loads a fresh copy.
async function loadHook() {
  vi.resetModules();
  const { useCompareList } = await import('./compareList');
  return renderHook(() => useCompareList());
}

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [a, b, c, d, e] = [1, 2, 3, 4, 5].map(id) as [string, string, string, string, string];

describe('useCompareList', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('adds, removes and remembers items on this device', async () => {
    const { result } = await loadHook();
    act(() => {
      result.current.toggle(a);
      result.current.toggle(b);
    });
    expect(result.current.ids).toEqual([a, b]);
    expect(window.localStorage.getItem('metrimunch.compare')).toBe(JSON.stringify([a, b]));

    act(() => {
      result.current.toggle(a);
    });
    expect(result.current.ids).toEqual([b]);
  });

  it('stops at four items', async () => {
    const { result } = await loadHook();
    act(() => {
      for (const entry of [a, b, c, d, e]) result.current.toggle(entry);
    });
    expect(result.current.ids).toEqual([a, b, c, d]);
    expect(result.current.isFull).toBe(true);
  });

  it('ignores storage it does not recognise', async () => {
    window.localStorage.setItem('metrimunch.compare', '{"not":"a list"}');
    const { result } = await loadHook();
    expect(result.current.ids).toEqual([]);
  });

  it('drops ids that are not catalog entry ids', async () => {
    window.localStorage.setItem('metrimunch.compare', JSON.stringify([a, 'oops', 42]));
    const { result } = await loadHook();
    expect(result.current.ids).toEqual([a]);
  });

  it('forgets items the catalog no longer has', async () => {
    const { result } = await loadHook();
    act(() => {
      result.current.toggle(a);
      result.current.toggle(b);
    });
    act(() => {
      result.current.keepOnly([b]);
    });
    expect(result.current.ids).toEqual([b]);
  });

  it('picks up changes made in another tab', async () => {
    const { result } = await loadHook();
    act(() => {
      window.localStorage.setItem('metrimunch.compare', JSON.stringify([c]));
      window.dispatchEvent(new StorageEvent('storage', { key: 'metrimunch.compare' }));
    });
    expect(result.current.ids).toEqual([c]);
  });
});
