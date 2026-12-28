import { z } from "zod";
import { displayNameSchema, localeSchema } from "./schema";

/**
 * Inputs to the profile and data-rights Server Actions (Phase 5 C2, FR-13, FR-18). Shape only;
 * RLS decides whose rows may change (`profiles` and `profile_settings`: own row only).
 */

export const themeSchema = z.enum(["system", "light", "dark"]);
export type PreferredTheme = z.infer<typeof themeSchema>;

/** The name; a picture sent with it is checked by the action itself (a file, never text). */
export const profileFormSchema = z.object({
  locale: localeSchema,
  displayName: displayNameSchema,
});

export const preferencesFormSchema = z.object({
  locale: localeSchema,
  preferredLocale: localeSchema,
  preferredTheme: themeSchema,
  /** Asked only where it can be kept (migration 21). */
  replyEmails: z.enum(["on", "off"]).optional(),
});

/** Deleting the account needs the password again, on a page of its own (owner, 2026-12-28). */
export const deleteAccountFormSchema = z.object({
  locale: localeSchema,
  password: z.string().min(1).max(256),
});

/** Messages of the profile forms (messages/*.json, namespace "Account"). */
export type ProfileMessageKey =
  | "invalidInput"
  | "unavailable"
  | "failed"
  | "rateLimited"
  | "saved"
  | "deletePasswordWrong"
  | "deleteNotDone"
  | "deleteLimited"
  | "deletePartly"
  | "deleteUnknown"
  | "avatarRemoved"
  | "avatarInvalid";

/** Where an avatar is stored: always re-encoded to WebP by the server. */
export const avatarPath = (userId: string) => `${userId}/avatar.webp`;

/** The avatar objects a reader may own (storage policy: `avatars/{user id}/avatar.{ext}`). */
export function avatarObjectPaths(userId: string): string[] {
  return ["jpg", "png", "webp"].map((extension) => `${userId}/avatar.${extension}`);
}
