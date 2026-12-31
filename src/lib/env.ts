import { z } from "zod";

/**
 * Public (browser-visible) environment. Validated at build time by next.config.ts and at
 * runtime before a Supabase client is created.
 *
 * Only *publishable* values belong here. A secret/service-role key in a NEXT_PUBLIC_ variable
 * would be inlined into client bundles, so it is rejected outright (ST-15).
 */

function jwtRole(token: string): string | null {
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    // atob works in Node and browsers (this module is shared by both).
    const json: unknown = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof json === "object" &&
      json !== null &&
      "role" in json &&
      typeof json.role === "string"
      ? json.role
      : null;
  } catch {
    return null;
  }
}

const publishableKey = z
  .string()
  .trim()
  .min(1, "is required")
  .refine((key) => !key.startsWith("sb_secret_"), {
    message:
      "is a SECRET key. Use the publishable key (sb_publishable_…); never expose secret keys.",
  })
  .refine((key) => !key.includes(".") || jwtRole(key) !== "service_role", {
    message: "is a service-role key. Use the publishable key; never expose the service role.",
  })
  .refine((key) => key.startsWith("sb_publishable_") || jwtRole(key) === "anon", {
    message: "must be a publishable key (sb_publishable_…) or the legacy anon key.",
  });

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url({ protocol: /^https?$/ }).optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.url({
    protocol: /^https?$/,
    error: (issue) => (issue.input === undefined ? "is required" : "must be an http(s) URL"),
  }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string({ error: "is required" }).pipe(publishableKey),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export class EnvError extends Error {
  override name = "EnvError";
}

type EnvSource = Record<string, string | undefined>;

/** Validates and returns the public env, or throws an EnvError listing every problem. */
export function parsePublicEnv(source: EnvSource): PublicEnv {
  const result = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SITE_URL: source.NEXT_PUBLIC_SITE_URL || undefined,
    NEXT_PUBLIC_SUPABASE_URL: source.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: source.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  if (result.success) return result.data;
  const problems = result.error.issues.map(
    (issue) => `  • ${issue.path.join(".") || "env"} ${issue.message}`,
  );
  throw new EnvError(
    `Invalid environment configuration:\n${problems.join("\n")}\n` +
      "Copy .env.example to .env.local and fill in the values from the Supabase dashboard " +
      "(Project Settings → API Keys).",
  );
}

/**
 * Reads the public env. Each NEXT_PUBLIC_ variable is referenced literally so Next.js can
 * inline it into client bundles.
 */
export function readPublicEnv(): PublicEnv {
  return parsePublicEnv({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

/** True when Supabase settings are present (they may still be invalid). */
export function hasSupabaseEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

/**
 * Build-time check, called from next.config.ts.
 * - Production builds fail fast with a clear message.
 * - Development warns instead, so the public preview runs before Supabase is configured.
 */
export function assertEnvAtBuild(source: EnvSource, mode: "production" | "development"): void {
  try {
    parsePublicEnv(source);
  } catch (error) {
    if (mode === "production" || !(error instanceof EnvError)) throw error;
    console.warn(`\n⚠ ${error.message}\n(Development continues without Supabase.)\n`);
  }
}

/**
 * Phase 6 analytics (server only; amendment A8). Neither value is NEXT_PUBLIC_, so neither can
 * reach a client bundle.
 * - ANALYTICS_HASH_KEY: 32 random bytes as 64 hex characters (`openssl rand -hex 32`), the HMAC
 *   key of the visitor pre-hash. Never in the database, the repository, a client or a log.
 * - ANALYTICS_CLIENT_IP_HEADER: the request header in which the hosting platform puts the
 *   visitor's address (a Phase 8 hosting decision; a test header locally and in CI).
 * Without both, nothing is counted (there is no unkeyed or address-less fallback).
 * - ANALYTICS_COUNTRY_HEADER (optional): the header in which the hosting platform puts the
 *   visitor's country as two letters. Without it, visits count as "other". The site looks up no
 *   address itself.
 */
export type AnalyticsEnv = { hashKey: string; clientIpHeader: string; countryHeader?: string };

const headerName = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9-]{1,64}$/);

const analyticsEnvSchema = z.object({
  hashKey: z.string().regex(/^[0-9a-fA-F]{64}$/),
  clientIpHeader: headerName,
});

export function readAnalyticsEnv(source: EnvSource = process.env): AnalyticsEnv | null {
  const result = analyticsEnvSchema.safeParse({
    hashKey: source.ANALYTICS_HASH_KEY,
    clientIpHeader: source.ANALYTICS_CLIENT_IP_HEADER,
  });
  if (!result.success) return null;
  const country = headerName.safeParse(source.ANALYTICS_COUNTRY_HEADER);
  return country.success ? { ...result.data, countryHeader: country.data } : result.data;
}

const secret = z.string().regex(/^[0-9a-f]{64}$/);

/**
 * What only the site's own server may do in the database (migration 21): hand out emails that are
 * due, open a guest's request, run the regular jobs. 64 hex characters (`openssl rand -hex 32`);
 * the database knows its SHA-256 only (private.set_server_key). Never NEXT_PUBLIC_, never logged.
 */
export function readServerKey(source: EnvSource = process.env): string | null {
  return secret.safeParse(source.SITE_SERVER_KEY).data ?? null;
}

/** What a scheduler has to send to /api/jobs. Another value of the same form. */
export function readJobsSecret(source: EnvSource = process.env): string | null {
  return secret.safeParse(source.JOBS_SECRET).data ?? null;
}

/**
 * The copies outside the database: the list of deletions and a note about each new one
 * (src/lib/recovery/). All five or none; server only, never logged.
 * - RECOVERY_COPY_URL: Backblaze B2's own address, https://api.backblazeb2.com. Nothing else is taken but a
 *   stand-in on this computer, and that not together with RECOVERY_COPY_REQUIRED.
 * - RECOVERY_COPY_BUCKET: the bucketId (24 characters), written down apart from the key, so that a key for
 *   another bucket shows.
 * - RECOVERY_COPY_TOKEN_ID and RECOVERY_COPY_TOKEN: the "keyID" and "applicationKey" of a key that may
 *   add files to that bucket and nothing else. The owner reads them with a key of their own
 *   (RECOVERY_READ_TOKEN_ID and RECOVERY_READ_TOKEN, scripts/backup/open-list-copy.mjs).
 * - RECOVERY_COPY_KEY: 64 hex characters (`openssl rand -hex 32`) that seal every file. The owner keeps
 *   a second copy of it apart from the server: without it nothing can be opened.
 */
export type RecoveryCopyEnv = {
  url: string;
  bucket: string;
  tokenId: string;
  token: string;
  key: string;
};

export function readRecoveryCopyEnv(source: EnvSource = process.env): RecoveryCopyEnv | null {
  const result = recoveryCopySchema.safeParse({
    url: source.RECOVERY_COPY_URL,
    bucket: source.RECOVERY_COPY_BUCKET,
    tokenId: source.RECOVERY_COPY_TOKEN_ID,
    token: source.RECOVERY_COPY_TOKEN,
    key: source.RECOVERY_COPY_KEY,
  });
  if (!result.success) return null;
  return source.RECOVERY_COPY_REQUIRED && result.data.url !== BACKBLAZE ? null : result.data;
}

/**
 * Whether deletions are meant to be known outside. RECOVERY_COPY_REQUIRED=yes says so once the place is in
 * use; one of the settings above says it as well, so half a set is a fault and not "nothing set up". Then a
 * reader is never told that something is recorded when it cannot be, the Studio warns and the regular job
 * answers 503 (fifth independent review, finding 5).
 */
export const isRecoveryExpected = (source: EnvSource = process.env): boolean =>
  ["REQUIRED", "URL", "BUCKET", "TOKEN_ID", "TOKEN", "KEY"].some(
    (name) => (source[`RECOVERY_COPY_${name}`] ?? "").trim() !== "",
  );

/**
 * The contact page's delivery (server only). None of these values is NEXT_PUBLIC_, so none can
 * reach a client bundle, and nothing prints them.
 * - CONTACT_API_URL and CONTACT_API_KEY: the email provider's sending address and key. The
 *   request has the shape of Resend's API (src/lib/mail/contact-mail.ts).
 * - CONTACT_FROM: the sender the provider has approved, e.g. `Gauruh <hello@example.org>`.
 * - CONTACT_TO: the author's private address. Never in the page, the code or a log.
 * Without all four, the contact page says that messages cannot be sent yet.
 */
export type ContactEnv = { apiUrl: string; apiKey: string; from: string; to: string };

const oneLine = z
  .string()
  .trim()
  .min(1)
  .max(320)
  .regex(/^[^\r\n]+$/);
const httpsOrThisComputer = z.url({ protocol: /^https?$/ }).refine((value) => {
  const url = URL.parse(value);
  // Plain http only to this computer: the local stand-ins used by the tests.
  return url?.protocol === "https:" || url?.hostname === "127.0.0.1";
});
const BACKBLAZE = "https://api.backblazeb2.com";
const recoveryCopySchema = z.object({
  url: z
    .string()
    .trim()
    .transform((value) => value.replace(/\/+$/, ""))
    .refine((value) => value === BACKBLAZE || /^http:\/\/127\.0\.0\.1:\d+$/.test(value)),
  bucket: z
    .string()
    .trim()
    .regex(/^[0-9a-f]{24}$/),
  // The keyID ends at the colon of the sign-in header.
  tokenId: z
    .string()
    .trim()
    .regex(/^[\x21-\x39\x3b-\x7e]{10,100}$/),
  token: z
    .string()
    .trim()
    .regex(/^[\x21-\x7e]{20,200}$/),
  key: secret,
});
const contactEnvSchema = z.object({
  apiUrl: httpsOrThisComputer,
  apiKey: oneLine,
  from: oneLine.regex(/@/),
  to: z.email(),
});

export function readContactEnv(source: EnvSource = process.env): ContactEnv | null {
  const result = contactEnvSchema.safeParse({
    apiUrl: source.CONTACT_API_URL,
    apiKey: source.CONTACT_API_KEY,
    from: source.CONTACT_FROM,
    to: source.CONTACT_TO,
  });
  return result.success ? result.data : null;
}

/** The request header with the visitor's address, once the hosting platform is known (Phase 8). */
export function readClientIpHeader(source: EnvSource = process.env): string | null {
  const name = source.ANALYTICS_CLIENT_IP_HEADER?.trim().toLowerCase() ?? "";
  return /^[a-z0-9-]{1,64}$/.test(name) ? name : null;
}
