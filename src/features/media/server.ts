import "server-only";
import { storageBudget } from "@/config/media";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatBytes } from "./schema";

/* Shared by the media and manga import actions (server only; not actions themselves). */

export type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export const SESSION_ENDED = "Your session has ended. Sign in again, then upload the file again.";
export const LEFTOVER =
  "Some uploaded files could not be removed. They are private and listed under “Files without a record”.";

export async function adminSession(): Promise<{ supabase: Supabase; token: string } | null> {
  try {
    await requireAdmin(); // verified claims at aal2 AND the database role
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
  const supabase = await createSupabaseServerClient();
  // The token is only forwarded to Storage, which verifies it itself; nothing here trusts it.
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { supabase, token } : null;
}

/** Bytes used in Storage across all buckets (the plan's quota counts them all). */
export async function storageUsed(supabase: Supabase): Promise<number | null> {
  const { data, error } = await supabase.rpc("media_storage_usage");
  if (error || !data) return null;
  return data.reduce((sum, row) => sum + Number(row.bytes), 0);
}

export function budgetError(used: number, adding: number): string | null {
  if (used + adding <= storageBudget.maxBytes) return null;
  return `Not enough storage left: ${formatBytes(used)} of ${formatBytes(storageBudget.maxBytes)} is used, and this upload needs about ${formatBytes(adding)}.`;
}
