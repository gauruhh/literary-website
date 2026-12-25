"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { mediaLimits } from "@/config/media";
import { makeAvatar } from "@/lib/media/image";
import { viewerFromClaims } from "@/lib/auth/claims";
import { cacheTags } from "@/lib/cache-tags";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  avatarObjectPaths,
  avatarPath,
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
type Session = Awaited<ReturnType<typeof readerSession>>;

/**
 * The works whose cached comment lists show this reader: expired when their name or picture
 * changes, so public pages never keep the old one (COMMENT-05).
 */
async function refreshComments({ supabase, viewer }: NonNullable<Session>) {
  const { data } = await supabase.from("comments").select("work_id").eq("user_id", viewer.userId);
  for (const workId of new Set((data ?? []).map((row) => row.work_id))) {
    updateTag(cacheTags.engagement(workId));
  }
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
  await refreshComments(session);
  refresh();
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
    redirect(`/${input.data.preferredLocale}/account/preferences?saved=1`);
  }
  return { ok: true, message: "saved", theme: input.data.preferredTheme };
}

const AVATAR_TYPES: readonly string[] = mediaLimits.avatar.types;

/**
 * Optional avatar (Phase 5 C2b). The server never stores what was uploaded: it validates the
 * image (whole decode, avatar size limits) and stores its own 256 × 256 WebP without metadata
 * in the reader's own folder, with the reader's session (Storage policy: own folder only).
 */
export async function uploadAvatar(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const locale = localeOf(formData);
  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0 || !AVATAR_TYPES.includes(file.type)) {
    return { message: "avatarInvalid" };
  }
  if (file.size > mediaLimits.avatar.maxBytes) return { message: "avatarInvalid" };
  const session = await readerSession();
  if (!session) redirect(signInPath(locale));
  const { supabase, viewer } = session;

  const avatar = await makeAvatar(
    Buffer.from(await file.arrayBuffer()),
    file.type as (typeof mediaLimits.avatar.types)[number],
  );
  if (!avatar.ok) return { message: "avatarInvalid" };
  const path = avatarPath(viewer.userId);
  const { error: uploadError } = await supabase.storage.from("avatars").upload(path, avatar.bytes, {
    contentType: "image/webp",
    upsert: true,
    cacheControl: "no-cache",
  });
  if (uploadError) return { message: "failed" };
  // Files of an older format, if any, go: one avatar per reader.
  await supabase.storage
    .from("avatars")
    .remove(avatarObjectPaths(viewer.userId).filter((other) => other !== path));
  const { error } = await supabase
    .from("profiles")
    .update({ avatar_path: path })
    .eq("id", viewer.userId);
  if (error) return { message: "failed" };
  await refreshComments(session);
  refresh();
  return { ok: true, message: "avatarSaved" };
}

export async function removeAvatar(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const session = await readerSession();
  if (!session) redirect(signInPath(localeOf(formData)));
  const { supabase, viewer } = session;
  const { error: storageError } = await supabase.storage
    .from("avatars")
    .remove(avatarObjectPaths(viewer.userId));
  if (storageError) return { message: "failed" };
  const { error } = await supabase
    .from("profiles")
    .update({ avatar_path: null })
    .eq("id", viewer.userId);
  if (error) return { message: "failed" };
  await refreshComments(session);
  refresh();
  return { ok: true, message: "avatarRemoved" };
}

/** The form's interface language, falling back to Nepali (the default locale). */
function localeOf(formData: FormData): "ne" | "en" {
  return field(formData, "locale") === "en" ? "en" : "ne";
}

/**
 * Deletes the reader's own account (FR-13, owner decision 3):
 * 1. the password is checked again with a real sign-in, which also gives the session the fresh
 *    password `amr` entry that `delete_own_account()` requires (at most five minutes old);
 * 2. the reader's avatar file is removed with their own session (storage policy), before the
 *    account, so no file outlives it;
 * 3. `delete_own_account()` deletes only the caller's auth user; the cascade removes profile,
 *    settings, comments, reactions, reports, limiter events and every session;
 * 4. the cached comment lists and reaction totals of the works they engaged with are expired;
 * 5. the cookies are cleared and the reader lands on the sign-in page with a notice.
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

  // The works whose public comment lists and reaction totals include this reader: their cached
  // entries are expired after the deletion, so nothing of the reader stays on public pages.
  const [ownComments, ownReactions] = await Promise.all([
    supabase.from("comments").select("work_id").eq("user_id", viewer.userId),
    supabase.from("reactions").select("work_id").eq("user_id", viewer.userId),
  ]);
  if (ownComments.error || ownReactions.error) return { message: "failed" };
  const works = new Set([...ownComments.data, ...ownReactions.data].map((row) => row.work_id));

  const { error } = await supabase.rpc("delete_own_account");
  if (error) return { message: "failed" };
  for (const workId of works) updateTag(cacheTags.engagement(workId));

  // The sessions are already gone with the account; this clears the cookies in this browser.
  await supabase.auth.signOut({ scope: "local" });
  redirect(`/${locale}/account/sign-in?deleted=1`);
}
