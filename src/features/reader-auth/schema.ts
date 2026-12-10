import { z } from "zod";
import { routing, type AppLocale } from "@/i18n/routing";

/**
 * Inputs to the reader account Server Actions (Phase 5 C1, CLAUDE.md rule 6). Shape only:
 * Supabase Auth decides whether credentials are right, and its own password policy (12
 * characters, lower and upper case and a digit; supabase/config.jsonc) is the final word.
 */

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** The sign-up and new-password rule, mirrored from Auth so readers learn it before sending. */
export const newPasswordSchema = z
  .string()
  .min(12)
  .max(256)
  .refine((value) => /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value));

export const displayNameSchema = z
  .string()
  .transform((value) => value.normalize("NFC").trim())
  .pipe(
    z
      .string()
      .min(1)
      .max(60)
      // No control, zero-width-space or bidi-override characters (DATABASE.md, profiles);
      // ZWJ and ZWNJ stay allowed for Devanagari.
      .refine((value) => !/[\u0000-\u001f\u007f-\u009f​‪-‮⁦-⁩﻿]/.test(value)),
  );

export const localeSchema = z.enum(routing.locales);

/** A same-site path to return to after signing in: `/ne/...` or `/en/...` only. */
export const nextPathSchema = z
  .string()
  .max(512)
  .regex(/^\/(?:ne|en)(?:\/[A-Za-z0-9\-._~%/]*)?(?:\?[A-Za-z0-9\-._~%&=]*)?$/)
  .refine((value) => !value.includes("//") && !value.includes("\\"));

/** The same site path in another interface language (`/ne/...` <-> `/en/...`). */
export function withLocale(path: string, locale: AppLocale): string {
  return path.replace(/^\/(?:ne|en)(?=\/|\?|$)/, `/${locale}`);
}

/** Name of the one-shot cookie that hands an account's theme to this browser at sign-in. */
export const THEME_SYNC_COOKIE = "theme-sync";

/** Honeypot: a field people never see. Anything in it means a script filled the form. */
export const honeypotSchema = z.literal("").optional();

export const signUpSchema = z.object({
  locale: localeSchema,
  email: emailSchema,
  password: newPasswordSchema,
  displayName: displayNameSchema,
  website: honeypotSchema,
});

export const signInSchema = z.object({
  locale: localeSchema,
  email: emailSchema,
  // Length rules belong to sign-up; sign-in only bounds the input size.
  password: z.string().min(1).max(256),
  next: nextPathSchema.optional(),
});

export const forgotPasswordSchema = z.object({
  locale: localeSchema,
  email: emailSchema,
  website: honeypotSchema,
});

export const newPasswordFormSchema = z
  .object({ locale: localeSchema, password: newPasswordSchema, confirm: z.string().max(256) })
  .refine((input) => input.password === input.confirm, { path: ["confirm"] });

/** Email links handled by /auth/confirm. */
export const confirmTypeSchema = z.enum(["signup", "email", "recovery"]);

/** Where a link sends people after it is confirmed. */
export function afterConfirm(type: z.infer<typeof confirmTypeSchema>, locale: AppLocale): string {
  return type === "recovery" ? `/${locale}/account/new-password` : `/${locale}/account?welcome=1`;
}

/** The keys of the messages the forms show (messages/*.json, namespace "Account"). */
export type AccountMessageKey =
  | "invalidInput"
  | "passwordRule"
  | "passwordsDiffer"
  | "signInFailed"
  | "rateLimited"
  | "unavailable"
  | "checkEmail"
  | "resetSent"
  | "failed";

type AuthErrorLike = { status?: number | undefined; code?: string | undefined } | null;

/**
 * Maps a Supabase Auth error to a message key. Only rate limiting and Auth's own password
 * rule are told apart: nothing reveals whether an address has an account.
 */
export function messageForAuthError(
  error: AuthErrorLike,
  fallback: AccountMessageKey,
): AccountMessageKey {
  if (!error) return fallback;
  if (
    error.status === 429 ||
    error.code === "over_request_rate_limit" ||
    error.code === "over_email_send_rate_limit"
  ) {
    return "rateLimited";
  }
  if (error.code === "weak_password") return "passwordRule";
  return fallback;
}

/**
 * The answer for an Auth error when an email was asked for (sign-up confirmation or password
 * reset). Auth limits how often it re-sends to the *same address*
 * (`over_email_send_rate_limit`); telling that apart would reveal that the address exists or
 * was just used, so it gets the normal answer, as does an address that already has an account.
 * Only the password rule and a general request limit are told apart.
 */
export function emailAnswer(
  error: AuthErrorLike,
  success: "checkEmail" | "resetSent",
): { ok: boolean; message: AccountMessageKey } {
  if (error?.code === "over_email_send_rate_limit") return { ok: true, message: success };
  const message = messageForAuthError(error, success);
  return { ok: message === success, message };
}
