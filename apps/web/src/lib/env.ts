/**
 * Browser-visible configuration. Only the Supabase URL and the publishable
 * (anon) key belong here: both are safe to expose because row-level security
 * decides what they can reach. Service-role keys must never be added.
 *
 * Checked by hand rather than with a schema library: it's two values, and
 * this code runs on every page load.
 */
export interface Env {
  VITE_SUPABASE_URL: string;
  VITE_SUPABASE_PUBLISHABLE_KEY: string;
}

function isUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function readEnv(source: Record<string, unknown> = import.meta.env): Env {
  const url = source.VITE_SUPABASE_URL;
  const key = source.VITE_SUPABASE_PUBLISHABLE_KEY;
  const missing = [
    isUrl(url) ? null : 'VITE_SUPABASE_URL',
    typeof key === 'string' && key.length >= 20 ? null : 'VITE_SUPABASE_PUBLISHABLE_KEY',
  ].filter((name): name is string => name !== null);
  if (missing.length > 0 || !isUrl(url) || typeof key !== 'string') {
    throw new Error(
      `Missing or invalid environment variables: ${missing.join(', ')}. See .env.example.`,
    );
  }
  return { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key };
}
