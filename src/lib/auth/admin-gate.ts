import type { Viewer } from "./claims";

/**
 * Routing for the admin area, decided in the proxy from *verified* JWT claims (getClaims).
 *
 * This is the optimistic gate (ARCHITECTURE.md ADR-003): it sends people to the right step
 * early. It is not the security boundary. Every admin page and Server Action re-checks the
 * session and the database role (src/lib/auth/admin.ts), and Postgres RLS requires the admin
 * role and an aal2 session for every admin read and write.
 */

export const ADMIN_HOME = "/admin";
export const ADMIN_LOGIN = "/admin/login";
export const ADMIN_MFA = "/admin/mfa";

/** True for `/admin` and anything below it (not `/administrator`). */
export function isAdminPath(pathname: string): boolean {
  return pathname === ADMIN_HOME || pathname.startsWith(`${ADMIN_HOME}/`);
}

export type AdminGateDecision = { action: "allow" } | { action: "redirect"; to: string };

const allow: AdminGateDecision = { action: "allow" };
const redirect = (to: string, pathname: string): AdminGateDecision =>
  pathname === to ? allow : { action: "redirect", to };

/**
 * - The sign-in page is always reachable. It decides for itself from the session *and* the
 *   database role, which avoids a redirect loop when a still-valid token carries an admin claim
 *   for a role that has since been revoked.
 * - Signed out, or signed in without the admin role → the sign-in page.
 * - Admin with a password-only (aal1) session → only the MFA step.
 * - Admin with an aal2 session → the admin area; the MFA page sends them home.
 */
export function adminGate(pathname: string, viewer: Viewer | null): AdminGateDecision {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === ADMIN_LOGIN) return allow;
  if (!viewer || !viewer.isAdmin) return redirect(ADMIN_LOGIN, path);
  if (viewer.aal !== "aal2") return redirect(ADMIN_MFA, path);
  if (path === ADMIN_MFA) return { action: "redirect", to: ADMIN_HOME };
  return allow;
}
