import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AuthorizationError, requireAdmin } from "./session";

export const SESSION_EXPIRED = "Your session has ended. Sign in again.";

/**
 * The administrator's own client for a Studio action, after the second factor; null when the
 * session has ended. The database checks both again in every function.
 */
export async function studioClient(options?: { bySite?: boolean }) {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
  return createSupabaseServerClient(options);
}
