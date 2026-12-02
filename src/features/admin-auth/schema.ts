import { z } from "zod";

/**
 * Inputs to the admin sign-in and MFA Server Actions (CLAUDE.md rule 6). Validation here is
 * only about shape; Supabase Auth decides whether credentials and codes are right.
 */

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  // Length rules belong to sign-up and password change; sign-in only bounds the input size.
  password: z.string().min(1).max(256),
});

export const totpCodeSchema = z
  .string()
  .transform((code) => code.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^\d{6}$/));

export const verifyTotpSchema = z.object({
  factorId: z.uuid(),
  code: totpCodeSchema,
});

/** What the sign-in and MFA forms show. Never echoes Supabase's own error text. */
export const authMessages = {
  invalidInput: "Enter your email address and password.",
  signInFailed: "Sign-in failed. Check your email and password, or use an administrator account.",
  rateLimited: "Too many attempts. Wait a few minutes, then try again.",
  invalidCode: "Enter the 6-digit code from your authenticator app.",
  codeRejected:
    "That code didn't work. Check that your device's clock is set automatically, then try the newest code.",
  alreadyEnrolled:
    "An authenticator is already set up for this account. Enter its code to continue.",
  enrollFailed: "The authenticator could not be set up. Reload the page and try again.",
  unavailable: "Sign-in is not available: Supabase is not configured for this environment.",
} as const;

export type AuthMessage = (typeof authMessages)[keyof typeof authMessages];

type AuthErrorLike = { status?: number | undefined; code?: string | undefined } | null;

/** Maps a Supabase Auth error to a safe message; only rate limiting is distinguished. */
export function messageForAuthError(error: AuthErrorLike, fallback: AuthMessage): AuthMessage {
  if (!error) return fallback;
  if (error.status === 429 || error.code === "over_request_rate_limit") {
    return authMessages.rateLimited;
  }
  return fallback;
}
