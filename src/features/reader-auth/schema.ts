import { z } from "zod";
import { SOCIAL } from "@/config/site";
import { routing, type AppLocale } from "@/i18n/routing";
import { isSlug } from "@/lib/reading/public-address";
import { withReturn, type AccountMessageKey } from "./messages";

export { withReturn, type AccountField, type AccountMessageKey } from "./messages";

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
  .refine((value) => !value.includes("//") && !value.includes("\\"))
  // No `.` or `..` parts, plain or encoded: a browser would resolve them to another page.
  .refine((value) => !/\/(?:\.|%2e){1,2}(?=\/|\?|$)/i.test(value));

/** The same site path in another interface language (`/ne/...` <-> `/en/...`). */
export function withLocale(path: string, locale: AppLocale): string {
  return path.replace(/^\/(?:ne|en)(?=\/|\?|$)/, `/${locale}`);
}

/**
 * AUTH-01 (P7-6 B): the reading page a new reader came from, which registration carries through the
 * confirmation email. Stricter than `nextPathSchema`: only a work or a chapter, on its public
 * address or its protected reading address, with no query at all, so nothing else (a key, an
 * email address, another page or site) can travel with it. Two more places need an account since
 * 2026-12-28 (owner) and are fixed names: the contact page, and this site's own way to one of the
 * author's four pages elsewhere. So are the account pages that emails lead to: the notices, a
 * reply, a decision and a request for help, named by an identifier that opens nothing by itself.
 * Anything else is dropped.
 */
export function readingReturn(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (MEMBERS.test(value)) return value;
  const match = /^\/(?:ne|en)\/(?:works|account\/read)\/([^/]+)(?:\/([^/]+))?$/.exec(value);
  if (!match || !isSlug(match[1]!)) return undefined;
  return match[2] === undefined || isSlug(match[2]) ? value : undefined;
}

const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const MEMBERS = new RegExp(
  `^/(?:ne|en)/(?:contact|go/(?:${SOCIAL.join("|")})|` +
    `account/(?:notifications(?:/reply/${UUID})?|notices/${UUID}|support(?:/${UUID})?))$`,
);

/** Whether the way back leads to one of these pages, not to a work or chapter. */
export const isMembersPage = (path: string | undefined) => path !== undefined && MEMBERS.test(path);

/** Whether a reading page is the private address of a protected work. */
export const isProtectedReading = (path: string | undefined) =>
  path !== undefined && /^\/(?:ne|en)\/account\/read\//.test(path);

/** The reading page carried inside an account address (an email link's `next`). */
export function carriedReturn(path: string | undefined): string | undefined {
  const url = path?.startsWith("/") ? URL.parse(path, "http://site.invalid") : null;
  if (!url || !/^\/(?:ne|en)\/account(?:\/new-password)?$/.test(url.pathname)) return undefined;
  const carried = url.searchParams.getAll("next");
  return carried.length === 1 ? readingReturn(carried[0]) : undefined;
}

/**
 * OI-S9: the reading page of someone who pressed the language switch on an account page. The
 * switch leads to the same page without its query, so the page before, which browsers name in the
 * `Referer` header, is the only place it is left. That header is optional and never trusted: it
 * counts only when it is this very page in the other language, on this host, and what it carries
 * passes the same strict rule as anywhere else. Otherwise there is simply no return address.
 */
export function returnBeforeSwitch(
  referer: string | null,
  host: string | null,
  locale: AppLocale,
  page: "sign-in" | "sign-up" | "forgot-password",
): string | undefined {
  const url = referer && host ? URL.parse(referer) : null;
  const other = locale === "en" ? "ne" : "en";
  if (!url || url.host !== host || url.pathname !== `/${other}/account/${page}`) return undefined;
  const carried = url.searchParams.getAll("next");
  const next = carried.length === 1 ? readingReturn(carried[0]) : undefined;
  return next && withLocale(next, locale);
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
  // At least 13 (owner, decision 2, 2026-12-28): the reader says so. No birth date, no proof, and
  // the answer is not kept: without it there is no account.
  age: z.literal("confirmed"),
  // The version of the Terms the form named. The database notes the agreement only if it is the one
  // in force (migration 32); without it, or with another, the reader is asked after signing in.
  terms: z
    .string()
    .regex(/^[1-9][0-9]{0,2}[.][0-9]{1,3}$/)
    .optional()
    .catch(undefined),
  website: honeypotSchema,
  /** Dropped, not refused, when it is not a reading page. */
  next: z.unknown().optional().transform(readingReturn),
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
  next: z.unknown().optional().transform(readingReturn),
});

/** Asking once more for the confirmation email (AUTH-04). */
export const resendSchema = z.object({
  locale: localeSchema,
  email: emailSchema,
  next: z.unknown().optional().transform(readingReturn),
});

export const newPasswordFormSchema = z
  .object({
    locale: localeSchema,
    password: newPasswordSchema,
    confirm: z.string().max(256),
    next: z.unknown().optional().transform(readingReturn),
  })
  .refine((input) => input.password === input.confirm, { path: ["confirm"] });

/** Email links handled by /auth/confirm. */
export const confirmTypeSchema = z.enum(["signup", "email", "recovery"]);

/**
 * Where a link sends people after it is confirmed: a recovery link always to the new-password
 * form, which keeps the reading page they came from; a new reader straight to that reading page
 * (in the language they registered in), with the confirmation said there when it is their own
 * private one; otherwise the page asked for, or the account.
 */
export function afterConfirm(
  type: z.infer<typeof confirmTypeSchema>,
  locale: AppLocale,
  next?: string,
): string {
  const reading = carriedReturn(next);
  if (type === "recovery") return withReturn(`/${locale}/account/new-password`, reading);
  if (reading) {
    const path = withLocale(reading, locale);
    // Public reading pages are the same for everyone (cached), so they carry no such notice.
    return isProtectedReading(path) ? `${path}?welcome=1` : path;
  }
  return next ?? `/${locale}/account?welcome=1`;
}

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
