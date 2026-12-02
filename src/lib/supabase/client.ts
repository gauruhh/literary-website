import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readPublicEnv } from "@/lib/env";

let browserClient: SupabaseClient | undefined;

/**
 * Supabase client for Client Components (interactive islands only). One instance per tab.
 * Holds only the publishable key; RLS enforces every permission.
 */
export function getSupabaseBrowserClient(): SupabaseClient {
  if (!browserClient) {
    const env = readPublicEnv();
    browserClient = createBrowserClient(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    );
  }
  return browserClient;
}
