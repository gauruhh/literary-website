import { createServerClient } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { hasSupabaseEnv, readPublicEnv } from "@/lib/env";

/** Supabase auth cookies are named sb-<project-ref>-auth-token (possibly chunked: .0, .1…). */
export function hasAuthCookie(request: Pick<NextRequest, "cookies">): boolean {
  return request.cookies.getAll().some(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name));
}

/**
 * Refreshes an expiring session, writes the new cookies onto `response`, and returns the
 * session's *verified* JWT claims (or null when signed out, invalid or unconfigured).
 *
 * Anonymous visitors (no auth cookie) skip this entirely, so public reading pages do no auth
 * work and stay cacheable. When a session cookie is present, getClaims() validates the JWT and
 * refreshes it if needed; Supabase also supplies no-store cache headers so a CDN never caches
 * a response carrying someone's session.
 *
 * The claims are for routing only (the admin gate); authorisation happens again on the page,
 * in Server Actions and in Postgres RLS.
 */
export async function refreshSession(
  request: NextRequest,
  response: NextResponse,
): Promise<unknown> {
  if (!hasAuthCookie(request) || !hasSupabaseEnv()) return null;

  const env = readPublicEnv();
  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          // Cache-Control/Expires/Pragma: never let a CDN cache a response carrying a session.
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      },
    },
  );

  // Do not put code between client creation and getClaims(): it is what refreshes the token.
  const { data, error } = await supabase.auth.getClaims();
  return error || !data ? null : data.claims;
}
