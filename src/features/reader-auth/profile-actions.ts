"use server";

import { redirect } from "next/navigation";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  avatarObjectPaths,
  deleteAccountFormSchema,
  preferencesFormSchema,
  profileFormSchema,
  type PreferredTheme,
  type ProfileMessageKey,
} from "./profile-schema";

/**
 * Profile and data-rights Server Actions (Phase 5 C2). Every call runs with the reader's own
 * session and the publishable key: RLS limits each to the caller's own rows, and no
 * service-role key is involved (CLAUDE.md rule 3). Administrators manage nothing here.
 */

export type ProfileFormState = {
  message?: ProfileMessageKey;
  ok?: boolean;
  /** The theme just saved, so the page can apply it at once. */
  theme?: PreferredTheme;
};

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

/** The signed-in reader (never an administrator), from verified claims. */
async function readerSession() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const viewer = data ? viewerFromClaims(data.claims) : null;
  return viewer && !viewer.isAdmin ? { supabase, viewer } : null;
}

const signInPath = (locale: string) => `/${locale}/account/sign-in`;

export async function updateProfile(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const input = profileFormSchema.safeParse({
    locale: field(formData, "locale"),
    displayName: field(formData, "displayName"),
  });
  if (!input.success) return { message: "invalidInput" };
  const session = await readerSession();
  if (!session) redirect(signInPath(input.data.locale));

  const { data, error } = await session.supabase
    .from("profiles")
    .update({ display_name: input.data.displayName })
    .eq("id", session.viewer.userId)
    .select("id");
  if (error || data.length !== 1) return { message: "failed" };
  return { ok: true, message: "saved" };
}

export async function updatePreferences(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const input = preferencesFormSchema.safeParse({
    locale: field(formData, "locale"),
    preferredLocale: field(formData, "preferredLocale"),
    preferredTheme: field(formData, "preferredTheme"),
  });
  if (!input.success) return { message: "invalidInput" };
  const session = await readerSession();
  if (!session) redirect(signInPath(input.data.locale));

  const { data, error } = await session.supabase
    .from("profile_settings")
    .update({
      preferred_locale: input.data.preferredLocale,
      preferred_theme: input.data.preferredTheme,
    })
    .eq("user_id", session.viewer.userId)
    .select("user_id");
  if (error || data.length !== 1) return { message: "failed" };
  // A new language takes effect at once: the account page reopens in it (FR-18).
  if (input.data.preferredLocale !== input.data.locale) {
    redirect(`/${input.data.preferredLocale}/account?saved=1`);
  }
  return { ok: true, message: "saved", theme: input.data.preferredTheme };
}

/**
 * Deletes the reader's own account (FR-13, owner decision 3):
 * 1. the password is checked again with a real sign-in, which also gives the session the fresh
 *    password `amr` entry that `delete_own_account()` requires (at most five minutes old);
 * 2. the reader's avatar file is removed with their own session (storage policy), before the
 *    account, so no file outlives it;
 * 3. `delete_own_account()` deletes only the caller's auth user; the cascade removes profile,
 *    settings, comments, reactions, reports, limiter events and every session;
 * 4. the cookies are cleared and the reader lands on the sign-in page with a notice.
 */
export async function deleteAccount(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const input = deleteAccountFormSchema.safeParse({
    locale: field(formData, "locale"),
    password: field(formData, "password"),
    confirm: field(formData, "confirm"),
  });
  if (!input.success) {
    const confirmMissing = input.error.issues.some((issue) => issue.path[0] === "confirm");
    return { message: confirmMissing ? "deleteConfirmMissing" : "invalidInput" };
  }
  const { locale, password } = input.data;
  const session = await readerSession();
  if (!session) redirect(signInPath(locale));
  const { supabase, viewer } = session;

  // getUser() asks Auth for the current address; never a value from the form.
  const { data: current } = await supabase.auth.getUser();
  const email = current.user?.email;
  if (!email || current.user?.id !== viewer.userId) redirect(signInPath(locale));

  const { data: again, error: authError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (authError || again.user?.id !== viewer.userId) {
    const limited = authError?.status === 429 || authError?.code === "over_request_rate_limit";
    return { message: limited ? "rateLimited" : "deletePasswordWrong" };
  }

  const { error: storageError } = await supabase.storage
    .from("avatars")
    .remove(avatarObjectPaths(viewer.userId));
  if (storageError) return { message: "failed" };

  const { error } = await supabase.rpc("delete_own_account");
  if (error) return { message: "failed" };

  // The sessions are already gone with the account; this clears the cookies in this browser.
  await supabase.auth.signOut({ scope: "local" });
  redirect(`/${locale}/account/sign-in?deleted=1`);
}
