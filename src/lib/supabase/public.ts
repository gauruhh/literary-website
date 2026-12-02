import "server-only";
import { createClient } from "@supabase/supabase-js";
import { readPublicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Supabase client for public, cacheable reads (reading pages). It never sees a cookie or a
 * session, so every query runs as `anon` and RLS returns only published material: drafts,
 * previews, Trash and unpublished chapters can never end up in a public cache entry.
 * Use it only inside `use cache` functions; signed-in work uses createSupabaseServerClient.
 */
export function createSupabasePublicClient() {
  const env = readPublicEnv();
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    },
  );
}
