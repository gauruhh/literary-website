"use server";

import { redirect } from "next/navigation";
import { ADMIN_HOME, ADMIN_LOGIN, ADMIN_MFA } from "@/lib/auth/admin-gate";
import { viewerFromClaims } from "@/lib/auth/claims";
import { siteConfig } from "@/config/site";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  authMessages,
  messageForAuthError,
  signInSchema,
  verifyTotpSchema,
  type AuthMessage,
} from "./schema";

/**
 * Admin sign-in and TOTP Server Actions (Phase 3, milestone 1).
 *
 * Every call runs with the publishable key and the caller's own session cookies; there is no
 * service-role key anywhere. Supabase Auth checks passwords and codes (and rate-limits them);
 * these actions only validate input shape, decide where to go next and never reveal why a
 * sign-in failed.
 */

export type FormState = { error?: AuthMessage };

export type EnrollState = FormState & {
  enrollment?: { factorId: string; qrCode: string; secret: string };
};

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

export async function signIn(_previous: FormState, formData: FormData): Promise<FormState> {
  if (!hasSupabaseEnv()) return { error: authMessages.unavailable };
  const input = signInSchema.safeParse({
    email: field(formData, "email"),
    password: field(formData, "password"),
  });
  if (!input.success) return { error: authMessages.invalidInput };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword(input.data);
  if (error || !data.session) {
    return { error: messageForAuthError(error, authMessages.signInFailed) };
  }

  // Only administrators may hold a session started here. The claim comes from the access token
  // hook and is verified by getClaims; the database role is re-checked after MFA.
  const claims = await supabase.auth.getClaims(data.session.access_token);
  const viewer = claims.data ? viewerFromClaims(claims.data.claims) : null;
  if (!viewer?.isAdmin) {
    await supabase.auth.signOut({ scope: "local" });
    return { error: authMessages.signInFailed };
  }

  redirect(viewer.aal === "aal2" ? ADMIN_HOME : ADMIN_MFA);
}

/** The signed-in administrator who still needs (or is doing) the MFA step, or null. */
async function pendingAdmin() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const viewer = data ? viewerFromClaims(data.claims) : null;
  return viewer?.isAdmin ? { supabase, viewer } : null;
}

/**
 * Starts TOTP enrolment. Allowed only while the account has no verified factor: once one
 * exists, replacing it needs the dashboard (docs/runbooks/admin-mfa.md), so a stolen password
 * alone can never add an attacker's authenticator.
 */
export async function startTotpEnrollment(): Promise<EnrollState> {
  if (!hasSupabaseEnv()) return { error: authMessages.unavailable };
  const session = await pendingAdmin();
  if (!session) redirect(ADMIN_LOGIN);
  const { supabase } = session;

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) redirect(ADMIN_LOGIN);
  const factors = userData.user.factors ?? [];
  if (factors.some((factor) => factor.status === "verified")) {
    return { error: authMessages.alreadyEnrolled };
  }

  // Abandoned set-up attempts leave unverified factors behind; remove them first.
  for (const factor of factors) {
    await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `Authenticator ${new Date().toISOString()}`,
    issuer: `${siteConfig.name.en} admin`,
  });
  if (error || !data) return { error: messageForAuthError(error, authMessages.enrollFailed) };

  return {
    enrollment: { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret },
  };
}

/** Verifies a TOTP code (first enrolment or a sign-in step-up) and upgrades the session to aal2. */
export async function verifyTotp(_previous: FormState, formData: FormData): Promise<FormState> {
  if (!hasSupabaseEnv()) return { error: authMessages.unavailable };
  const input = verifyTotpSchema.safeParse({
    factorId: field(formData, "factorId"),
    code: field(formData, "code"),
  });
  if (!input.success) return { error: authMessages.invalidCode };

  const session = await pendingAdmin();
  if (!session) redirect(ADMIN_LOGIN);

  const { error } = await session.supabase.auth.mfa.challengeAndVerify(input.data);
  if (error) return { error: messageForAuthError(error, authMessages.codeRejected) };

  redirect(ADMIN_HOME);
}

export async function signOut(): Promise<void> {
  if (hasSupabaseEnv()) {
    const supabase = await createSupabaseServerClient();
    // Delete this admin's local-recovery key, so any copy left in a browser can never be
    // decrypted again (RLS: only the owner's aal2 session can; otherwise this does nothing).
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    if (typeof userId === "string") {
      await supabase.from("editor_recovery_keys").delete().eq("user_id", userId);
    }
    await supabase.auth.signOut({ scope: "local" });
  }
  redirect(ADMIN_LOGIN);
}
