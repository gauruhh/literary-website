import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkAdmin, viewerFromClaims, type Viewer } from "./claims";

/**
 * The current visitor, from a *verified* JWT (getClaims validates the signature; getSession
 * does not and must never be trusted on the server — CLAUDE.md rule 4).
 */
export async function getViewer(): Promise<Viewer | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return null;
  return viewerFromClaims(data.claims);
}

export class AuthorizationError extends Error {
  override name = "AuthorizationError";
  constructor(readonly reason: "unauthenticated" | "forbidden" | "mfa_required") {
    super(reason);
  }
}

/**
 * Guard for admin pages and Server Actions (Phase 3). Fails closed. Postgres RLS remains the
 * real boundary; this only stops the request early and picks the right redirect.
 */
export async function requireAdmin(): Promise<Viewer> {
  const result = checkAdmin(await getViewer());
  if (!result.ok) throw new AuthorizationError(result.reason);
  return result.viewer;
}
