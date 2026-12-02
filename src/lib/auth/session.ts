import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ADMIN_LOGIN, ADMIN_MFA } from "./admin-gate";
import { checkAdmin, viewerFromClaims, type AdminCheck, type Viewer } from "./claims";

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

/**
 * Full administrator check: the verified token must carry the admin claim at aal2 (checkAdmin)
 * AND the database must still hold the role. `user_roles` is readable only through
 * private.is_admin_aal2() under RLS, so the row comes back only for a current aal2 admin; a
 * revoked role fails here on the very next request, even while the old token is still valid.
 */
export async function checkAdminSession(): Promise<AdminCheck> {
  const result = checkAdmin(await getViewer());
  if (!result.ok) return result;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", result.viewer.userId)
    .maybeSingle();
  if (error || data?.role !== "admin") return { ok: false, reason: "forbidden" };
  return result;
}

export class AuthorizationError extends Error {
  override name = "AuthorizationError";
  constructor(readonly reason: "unauthenticated" | "forbidden" | "mfa_required") {
    super(reason);
  }
}

/**
 * Guard for admin Server Actions. Fails closed. Postgres RLS remains the real boundary; this
 * stops the request early with a typed reason.
 */
export async function requireAdmin(): Promise<Viewer> {
  const result = await checkAdminSession();
  if (!result.ok) throw new AuthorizationError(result.reason);
  return result.viewer;
}

/**
 * Guard for admin pages: call it at the top of every admin page (layouts do not re-run on
 * client navigation, so a layout check alone is not enough). Sends people to the right step.
 */
export async function requireAdminPage(): Promise<Viewer> {
  const result = await checkAdminSession();
  if (result.ok) return result.viewer;
  redirect(result.reason === "mfa_required" ? ADMIN_MFA : ADMIN_LOGIN);
}
