import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm, SignOutButton } from "@/features/admin-auth/components";
import { ADMIN_HOME, ADMIN_MFA } from "@/lib/auth/admin-gate";
import { checkAdminSession, getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };

/** Administrator sign-in. There is deliberately no sign-up or password-reset link here. */
export default async function AdminLoginPage() {
  const viewer = hasSupabaseEnv() ? await getViewer() : null;

  if (viewer?.isAdmin) {
    if (viewer.aal !== "aal2") redirect(ADMIN_MFA);
    if ((await checkAdminSession()).ok) redirect(ADMIN_HOME);
  }

  return (
    <section aria-labelledby="sign-in-heading" className="mx-auto max-w-sm space-y-6">
      <h1 id="sign-in-heading" className="font-display text-3xl">
        Sign in
      </h1>
      {viewer ? (
        // Signed in, but not (or no longer) an administrator.
        <div className="space-y-4">
          <p>This account doesn&apos;t have administrator access.</p>
          <SignOutButton />
        </div>
      ) : (
        <SignInForm />
      )}
    </section>
  );
}
