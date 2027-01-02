import "server-only";
import { createClient } from "@supabase/supabase-js";
import { hasSupabaseEnv, readPublicEnv, readServerKey } from "@/lib/env";
import type { Database } from "./database.types";

/** The header private.is_server() looks at (migration 21). */
export const SERVER_KEY_HEADER = "x-site-key";

/**
 * The site itself, acting for nobody: an ordinary visitor (`anon`) plus the server key, which the
 * database accepts for a few functions only (emails that are due, regular jobs, guests' requests).
 * Not a service-role key: every table and every other function treats it as a visitor. Null
 * without the settings.
 */
export function createSupabaseSiteClient() {
  const key = readServerKey();
  if (!key || !hasSupabaseEnv()) return null;
  const env = readPublicEnv();
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { [SERVER_KEY_HEADER]: key } },
    },
  );
}
