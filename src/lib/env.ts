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
