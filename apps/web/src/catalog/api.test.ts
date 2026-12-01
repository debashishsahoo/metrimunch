import { describe, expect, it, vi } from 'vitest';
import { escapeLike } from './api';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('escapeLike', () => {
  it('escapes ilike wildcards so they match literally', () => {
    expect(escapeLike('100%')).toBe('100\\%');
    expect(escapeLike('low_carb')).toBe('low\\_carb');
    expect(escapeLike('a\\b')).toBe('a\\\\b');
  });

  it('leaves ordinary text alone', () => {
    expect(escapeLike('chicken laksa')).toBe('chicken laksa');
  });
});
