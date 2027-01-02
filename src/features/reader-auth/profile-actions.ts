"use server";

import { refresh, revalidateTag, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { mediaLimits } from "@/config/media";
import { makeAvatar } from "@/lib/media/image";
import { viewerFromClaims } from "@/lib/auth/claims";
import { cacheTags } from "@/lib/cache-tags";
import { hasSupabaseEnv } from "@/lib/env";
import { recordDeletion, recordSoon } from "@/lib/recovery/notes";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readerState } from "./account-data";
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

const AVATAR_TYPES: readonly string[] = mediaLimits.avatar.types;

/**
 * The reader's name and, when they chose a new one, their picture: one answer for both, so
 * nothing changes before the reader saves (the account's edit page).
 *
 * The server never stores the picture that was uploaded: it validates the image (whole decode,
 * avatar size limits) and stores its own 256 × 256 WebP without metadata in the reader's own
 * folder, with the reader's session (Storage policy: own folder only). Everything is checked
 * before anything is written, so a refused picture leaves the name as it was too.
 */
export async function saveProfile(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const input = profileFormSchema.safeParse({
    locale: field(formData, "locale"),
    displayName: field(formData, "displayName"),
  });
  if (!input.success) return { message: "invalidInput" };
  const sent = formData.get("avatar");
  // A form without a chosen file sends an empty one.
  const file = sent instanceof File && sent.size > 0 ? sent : null;
  if (file && (!AVATAR_TYPES.includes(file.type) || file.size > mediaLimits.avatar.maxBytes)) {
    return { message: "avatarInvalid" };
  }
  const session = await readerSession();
  if (!session) redirect(signInPath(input.data.locale));
  const { supabase, viewer } = session;
  // The database refuses it as well; here nothing is uploaded first.
  if ((await readerState(supabase)).age) redirect(`/${input.data.locale}/account/terms`);

  let path: string | null = null;
  if (file) {
    const avatar = await makeAvatar(
      Buffer.from(await file.arrayBuffer()),
      file.type as (typeof mediaLimits.avatar.types)[number],
    );
    if (!avatar.ok) return { message: "avatarInvalid" };
    path = avatarPath(viewer.userId);
    const { error } = await supabase.storage.from("avatars").upload(path, avatar.bytes, {
      contentType: "image/webp",
      upsert: true,
      cacheControl: "no-cache",
    });
    if (error) return { message: "failed" };
    // Files of an older format, if any, go: one avatar per reader.
    await supabase.storage
      .from("avatars")
      .remove(avatarObjectPaths(viewer.userId).filter((other) => other !== path));
  }
  const { data, error } = await supabase
    .from("profiles")
    .update({ display_name: input.data.displayName, ...(path ? { avatar_path: path } : {}) })
    .eq("id", viewer.userId)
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
    // An empty box sends nothing, so the form says that it asked.
    ...(field(formData, "replyEmailsAsked") === "1"
      ? { replyEmails: field(formData, "replyEmails") === "on" ? "on" : "off" }
      : {}),
  });
  if (!input.success) return { message: "invalidInput" };
  const session = await readerSession();
  if (!session) redirect(signInPath(input.data.locale));

  const { data, error } = await session.supabase
    .from("profile_settings")
    .update({
      preferred_locale: input.data.preferredLocale,
      preferred_theme: input.data.preferredTheme,
      ...(input.data.replyEmails ? { reply_emails: input.data.replyEmails === "on" } : {}),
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

/** Removes the picture at once: the page has asked first. */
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
 * Deletes the reader's own account (FR-13, owner decision 3; the owner's design of 2026-12-28):
 * 1. the password is checked again with a real sign-in, which also gives the session the fresh
 *    password `amr` entry that `delete_own_account()` requires (at most five minutes old);
 * 2. the works whose public pages show this reader are noted;
 * 3. the reader's avatar file is removed with their own session (storage policy), before the
 *    account, so no file outlives it;
 * 4. `delete_own_account()` deletes only the caller's auth user; the cascade removes profile,
 *    settings, comments, reactions, reports, limiter events, access and every session. Other
 *    readers' replies stay;
 * 5. the cached comment lists and reaction totals of those works are expired, the cookies are
 *    cleared, and the reader lands on the home page, which says that it is done.
 *
 * Every answer says what is known and no more. "Nothing was deleted" is said only before step 3.
 */
export async function deleteAccount(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  if (!hasSupabaseEnv()) return { message: "unavailable" };
  const input = deleteAccountFormSchema.safeParse({
    locale: field(formData, "locale"),
    password: field(formData, "password"),
  });
  if (!input.success) return { message: "invalidInput" };
  const { locale, password } = input.data;
  const session = await readerSession();
  if (!session) redirect(signInPath(locale));
  const { supabase, viewer } = session;

  // getUser() asks Auth for the current address; never a value from the form.
  const { data: current, error: userError } = await supabase.auth.getUser();
  if (userError && !isRefusal(userError)) return { message: "deleteNotDone" };
  const email = current.user?.email;
  if (!email || current.user?.id !== viewer.userId) redirect(signInPath(locale));

  const { data: again, error: authError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (authError || again.user?.id !== viewer.userId) {
    if (authError?.status === 429 || authError?.code === "over_request_rate_limit") {
      return { message: "deleteLimited" };
    }
    return { message: isRefusal(authError) ? "deletePasswordWrong" : "deleteNotDone" };
  }

  // The works whose public comment lists and reaction totals include this reader: their cached
  // entries are expired after the deletion, so nothing of the reader stays on public pages.
  const [ownComments, ownReactions] = await Promise.all([
    supabase.from("comments").select("work_id").eq("user_id", viewer.userId),
    supabase.from("reactions").select("work_id").eq("user_id", viewer.userId),
  ]);
  if (ownComments.error || ownReactions.error) return { message: "deleteNotDone" };
  const works = new Set([...ownComments.data, ...ownReactions.data].map((row) => row.work_id));

  const { error: storageError } = await supabase.storage
    .from("avatars")
    .remove(avatarObjectPaths(viewer.userId));
  // Whether the file went is not certain; the account did not.
  if (storageError) return { message: "deletePartly" };

  const { error } = await supabase.rpc("delete_own_account");
  if (error) {
    // Either the database said no, or its answer was lost on the way, which says nothing about the account. Only
    // Auth's own word that the account of this very session does not exist proves that it is gone: no session,
    // too many requests or any other refusal does not (fifth independent review, finding 1).
    const { error: gone } = await supabase.auth.getUser();
    if (gone?.code !== "user_not_found") {
      if (isRolledBack(error)) return { message: "deletePartly" };
      // If it is gone after all, neither the public pages nor the recovery system wait for the next look.
      after(() => {
        for (const workId of works) revalidateTag(cacheTags.engagement(workId), { expire: 0 });
      });
      recordSoon();
      return { message: "deleteUnknown" };
    }
  }
  for (const workId of works) updateTag(cacheTags.engagement(workId));
  // The account is gone. This only decides what may truthfully be said about the recovery system.
  const late = (await recordDeletion()) === "late";

  // The sessions are already gone with the account; this clears the cookies in this browser.
  await supabase.auth.signOut({ scope: "local" });
  redirect(`/${locale}#account-deleted${late ? "-late" : ""}`);
}

/**
 * The database's own codes for a statement it certainly did not carry out: a value or a rule that does not fit (22, 23,
 * 42, 55, P0), no right to it (28, 42), a database that only reads (25006), a transaction it took back (40001, 40P01)
 * or a time limit (57014). Everything else is not certain: 40003 says itself that the outcome is not known, and after
 * 08… or 57P01 the connection was gone, perhaps after the commit (sixth independent review, R4).
 */
const isRolledBack = ({ code }: { code?: string | undefined }) =>
  /^((22|23|28|42|55|P0)[0-9A-Z]{3}|25006|40001|40P01|57014)$/.test(code ?? "");

/** Auth answered and said no, which is not the same as no answer or a fault of its own. */
const isRefusal = (error: { status?: number | undefined } | null) =>
  error?.status !== undefined && error.status >= 400 && error.status < 500;
