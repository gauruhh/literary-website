"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { policyValues } from "@/config/policy-values";
import { siteConfig } from "@/config/site";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { mailSoon } from "@/lib/mail/soon";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseSiteClient } from "@/lib/supabase/site";
import {
  forgotPasswordSchema,
  messageForAuthError,
  newPasswordFormSchema,
  resendSchema,
  signInSchema,
  emailAnswer,
  signUpSchema,
  withReturn,
  THEME_SYNC_COOKIE,
  withLocale,
  type AccountField,
  type AccountMessageKey,
} from "./schema";
import { themeSchema } from "./profile-schema";

/**
 * Reader account Server Actions (Phase 5 C1). Every call uses the publishable key and the
 * caller's own cookies: no service-role key (CLAUDE.md rule 3). Supabase Auth checks
 * passwords, sends the emails and rate-limits both. These actions validate input, never say
 * whether an address has an account (sign-up and reset always answer the same), and never
 * echo Auth's own error text.
 */

export type AccountFormState = {
  message?: AccountMessageKey;
  ok?: boolean;
  /** The fields that were not filled in as asked (their form only, nothing about accounts). */
  fields?: AccountField[];
};

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

/** A form that does not have what was asked for, naming the fields to correct. */
function incomplete(issues: readonly { path: PropertyKey[] }[]): AccountFormState {
  const named = issues.map((issue) => issue.path[0]);
  const fields = (["displayName", "email", "password", "age"] as const).filter((f) =>
    named.includes(f),
  );
  return { message: "invalidInput", ...(fields.length > 0 ? { fields } : {}) };
}

/**
 * Where an email link leads once confirmed. The templates (supabase/templates) link to
 * /auth/confirm on the site URL and pass this address along as `next`.
 */
const destination = (path: string) => `${siteConfig.url}${path}`;

export async function signUp(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const input = signUpSchema.safeParse({
    locale: field(formData, "locale"),
    email: field(formData, "email"),
    password: field(formData, "password"),
    displayName: field(formData, "displayName"),
    age: field(formData, "age"),
    terms: field(formData, "terms"),
    website: field(formData, "website"),
    next: field(formData, "next"),
  });
  if (!input.success) {
    const passwordIssue = input.error.issues.some((issue) => issue.path[0] === "password");
    // A filled honeypot gets the normal answer, so a script learns nothing.
    const honeypot = input.error.issues.some((issue) => issue.path[0] === "website");
    if (honeypot) return { ok: true, message: "checkEmail" };
    if (passwordIssue) return { message: "passwordRule" };
    const only = input.error.issues.every((issue) => issue.path[0] === "age");
    return only ? { message: "ageMissing", fields: ["age"] } : incomplete(input.error.issues);
  }
  const { locale, email, password, displayName, next, terms } = input.data;

  if (await refused(email, locale)) return { ok: true, message: "checkEmail" };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // The reading page travels inside the account address: the hosted project lets email
      // links lead to account pages only. /auth/confirm checks it again and opens it (AUTH-01).
      emailRedirectTo: destination(withReturn(`/${locale}/account?welcome=1`, next)),
      // The age as it was confirmed, not a birth date; the database adds when (migration 27).
      data: {
        display_name: displayName,
        locale,
        age_declared: policyValues.minimumAge,
        // What this form showed, never what happens to apply when it arrives.
        ...(terms ? { terms_version: terms } : {}),
      },
    },
  });
  // An existing or just-used address gets the same answer as a new one (no enumeration).
  return emailAnswer(error, "checkEmail");
}

/**
 * An address whose account was suspended for good and then deleted (migration 28). The database
 * keeps only a protected mark of it and tells the owner of the mailbox; here the answer is the
 * usual one, so nobody learns anything about an address. Without the site's key, before the
 * migration or when it cannot be asked, registration goes on: the database marks such an account
 * itself.
 */
async function refused(email: string, locale: string): Promise<boolean> {
  const { data } =
    (await createSupabaseSiteClient()?.rpc("refuse_registration", {
      p_email: email,
      p_locale: locale,
    })) ?? {};
  if (data !== true) return false;
  mailSoon();
  // An ordinary registration takes a moment as well.
  await new Promise((resolve) => setTimeout(resolve, 400 + Math.random() * 600));
  return true;
}

/**
 * Sends the confirmation email again (AUTH-04). Auth sends it only to an address that registered
 * and has not confirmed, at most once a minute; the answer here is the same for every address.
 */
export async function resendConfirmation(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const input = resendSchema.safeParse({
    locale: field(formData, "locale"),
    email: field(formData, "email"),
    next: field(formData, "next"),
  });
  if (!input.success) return incomplete(input.error.issues);
  const { locale, email, next } = input.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: destination(withReturn(`/${locale}/account?welcome=1`, next)) },
  });
  return emailAnswer(error, "checkEmail");
}

export async function signIn(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const input = signInSchema.safeParse({
    locale: field(formData, "locale"),
    email: field(formData, "email"),
    password: field(formData, "password"),
    next: field(formData, "next") || undefined,
  });
  if (!input.success) return incomplete(input.error.issues);
  const { locale, email, password, next } = input.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) return { message: messageForAuthError(error, "signInFailed") };

  // Administrators sign in only at /admin (with MFA): keep the two kinds of session apart.
  const claims = await supabase.auth.getClaims(data.session.access_token);
  const viewer = claims.data ? viewerFromClaims(claims.data.claims) : null;
  if (!viewer || viewer.isAdmin) {
    await supabase.auth.signOut({ scope: "local" });
    return { message: "signInFailed" };
  }

  // FR-18 and the account's language: the destination opens in the reader's saved language,
  // and their saved theme is handed to this browser once (applied before paint by ThemeScript).
  const { data: settings } = await supabase
    .from("profile_settings")
    .select("preferred_locale, preferred_theme")
    .eq("user_id", viewer.userId)
    .maybeSingle();
  const preferred = settings?.preferred_locale === "en" ? "en" : settings ? "ne" : locale;
  const theme = themeSchema.safeParse(settings?.preferred_theme);
  if (theme.success) {
    (await cookies()).set(THEME_SYNC_COOKIE, theme.data, {
      path: "/",
      maxAge: 300,
      sameSite: "lax",
      secure: siteConfig.url.startsWith("https://"),
    });
  }
  redirect(withLocale(next ?? `/${locale}/account`, preferred));
}

export async function requestPasswordReset(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const input = forgotPasswordSchema.safeParse({
    locale: field(formData, "locale"),
    email: field(formData, "email"),
    website: field(formData, "website"),
    next: field(formData, "next"),
  });
  if (!input.success) {
    const honeypot = input.error.issues.some((issue) => issue.path[0] === "website");
    return honeypot ? { ok: true, message: "resetSent" } : incomplete(input.error.issues);
  }
  const { locale, email, next } = input.data;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    // The work or chapter the reader came from goes with it, as for registration (AUTH-01).
    redirectTo: destination(withReturn(`/${locale}/account/new-password`, next)),
  });
  // Same answer whether or not the address has an account; only rate limiting is told apart.
  return emailAnswer(error, "resetSent");
}

/** Sets a new password in the session a recovery link started (or a signed-in session). */
export async function setNewPassword(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const input = newPasswordFormSchema.safeParse({
    locale: field(formData, "locale"),
    password: field(formData, "password"),
    confirm: field(formData, "confirm"),
    next: field(formData, "next"),
  });
  if (!input.success) {
    const differ = input.error.issues.some((issue) => issue.path[0] === "confirm");
    return { message: differ ? "passwordsDiffer" : "passwordRule" };
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const viewer = data ? viewerFromClaims(data.claims) : null;
  if (!viewer || viewer.isAdmin) redirect(`/${input.data.locale}/account/sign-in`);

  const { error } = await supabase.auth.updateUser({ password: input.data.password });
  if (error) return { message: messageForAuthError(error, "failed") };
  // The account page says it is done and offers the way back to the reading page.
  redirect(withReturn(`/${input.data.locale}/account?password=changed`, input.data.next));
}

export async function signOut(formData: FormData): Promise<void> {
  const locale = field(formData, "locale") === "en" ? "en" : "ne";
  if (hasSupabaseEnv()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut({ scope: "local" });
  }
  redirect(`/${locale}`);
}
