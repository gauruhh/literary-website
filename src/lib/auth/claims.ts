import { z } from "zod";

/**
 * The signed-in visitor, derived from verified JWT claims (supabase.auth.getClaims()).
 *
 * `isAdmin` comes from the `user_role` claim added by public.custom_access_token_hook. It is
 * for *routing and UI only*. Every admin read and write is re-checked by Postgres RLS through
 * private.is_admin_aal2(), which consults public.user_roles directly.
 */
export type Viewer = {
  userId: string;
  aal: "aal1" | "aal2";
  isAdmin: boolean;
};

const claimsSchema = z.object({
  sub: z.uuid(),
  role: z.literal("authenticated"),
  aal: z.enum(["aal1", "aal2"]).catch("aal1"),
  user_role: z.literal("admin").nullish().catch(null),
});

export function viewerFromClaims(claims: unknown): Viewer | null {
  const parsed = claimsSchema.safeParse(claims);
  if (!parsed.success) return null;
  return {
    userId: parsed.data.sub,
    aal: parsed.data.aal,
    isAdmin: parsed.data.user_role === "admin",
  };
}

export type AdminCheck =
  | { ok: true; viewer: Viewer }
  | { ok: false; reason: "unauthenticated" | "forbidden" | "mfa_required" };

/** Administrator access needs the admin role AND a multi-factor (aal2) session (rule 4). */
export function checkAdmin(viewer: Viewer | null): AdminCheck {
  if (!viewer) return { ok: false, reason: "unauthenticated" };
  if (!viewer.isAdmin) return { ok: false, reason: "forbidden" };
  if (viewer.aal !== "aal2") return { ok: false, reason: "mfa_required" };
  return { ok: true, viewer };
}
