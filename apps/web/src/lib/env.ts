import { z } from 'zod';

/**
 * Browser-visible configuration. Only the Supabase URL and the publishable
 * (anon) key belong here: both are safe to expose because row-level security
 * decides what they can reach. Service-role keys must never be added.
 */
const envSchema = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
});

export type Env = z.infer<typeof envSchema>;

export function readEnv(source: Record<string, unknown> = import.meta.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const missing = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Missing or invalid environment variables: ${missing}. See .env.example.`);
  }
  return result.data;
}
