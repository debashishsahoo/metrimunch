import type { Session } from '@supabase/supabase-js';

/**
 * Whether the signed-in person is an admin. The role lives in app_metadata,
 * which only the service role can set, so a user can't make themselves one.
 * This only decides what the UI shows: the database checks the same claim
 * (private.is_admin) before returning or changing anything.
 */
export function isAdmin(session: Session | null): boolean {
  const metadata: Record<string, unknown> = session?.user.app_metadata ?? {};
  return metadata.role === 'admin';
}
