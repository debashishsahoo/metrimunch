import { describe, expect, it } from 'vitest';
import { readEnv } from './env';

describe('readEnv', () => {
  it('accepts a URL and a publishable key', () => {
    const env = readEnv({
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example_key_value',
    });
    expect(env.VITE_SUPABASE_URL).toBe('http://127.0.0.1:54321');
  });

  it('names the missing variables in its error', () => {
    expect(() => readEnv({ VITE_SUPABASE_URL: 'not a url' })).toThrow(
      /VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY/,
    );
  });
});
