import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignOutButton, TotpChallenge, TotpEnrollment } from "@/features/admin-auth/components";
import { ADMIN_HOME, ADMIN_LOGIN } from "@/lib/auth/admin-gate";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Two-factor authentication" };

/**
 * Second step for administrators with a password-only (aal1) session: verify the TOTP code, or
 * set up an authenticator if none is verified yet. Readers are sent back to sign-in.
 */
export default async function AdminMfaPage() {
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  if (!viewer?.isAdmin) redirect(ADMIN_LOGIN);
  if (viewer.aal === "aal2") redirect(ADMIN_HOME);

  // getUser asks the Auth server, so the factor list is current.
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect(ADMIN_LOGIN);
  const factor = data.user.factors?.find(
    (candidate) => candidate.factor_type === "totp" && candidate.status === "verified",
  );

  return (
    <section aria-labelledby="mfa-heading" className="mx-auto max-w-md space-y-6">
      <h1 id="mfa-heading" className="font-display text-3xl">
        {factor ? "Enter your code" : "Set up two-factor authentication"}
      </h1>
      {factor ? (
        <>
          <p>Open your authenticator app and enter the current 6-digit code.</p>
          <TotpChallenge factorId={factor.id} />
        </>
      ) : (
        <TotpEnrollment />
      )}
      <div className="border-t border-parchment pt-6">
        <SignOutButton label="Cancel and sign out" />
      </div>
    </section>
  );
}
