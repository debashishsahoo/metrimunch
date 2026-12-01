import { describe, expect, it, vi } from 'vitest';
import { sizeRank } from './api';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('sizeRank', () => {
  it('orders sizes smallest first', () => {
    const sizes = ['Big', 'Regular', 'Small', 'Mini'];
    expect(sizes.sort((a, b) => sizeRank(a) - sizeRank(b))).toEqual([
      'Mini',
      'Small',
      'Regular',
      'Big',
    ]);
  });

  it('puts unrecognised labels last', () => {
    expect(sizeRank('With chips')).toBeGreaterThan(sizeRank('Big'));
  });
});
