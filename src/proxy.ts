import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { adminGate, isAdminPath } from "./lib/auth/admin-gate";
import { viewerFromClaims } from "./lib/auth/claims";
import {
  buildAdminContentSecurityPolicy,
  createNonce,
  isHttpsOnly,
  originOf,
} from "./lib/security/headers";
import { refreshSession } from "./lib/supabase/proxy";

const handleLocale = createMiddleware(routing);

/**
 * Public pages:
 *   1. Locale routing (`/` → `/ne`; unknown prefixes handled by next-intl).
 *   2. Supabase session refresh, only when an auth cookie is present (anonymous reading does
 *      no auth work and stays cacheable).
 *   Their security headers, including the static CSP, are set in next.config.ts.
 *
 * Admin area (`/admin`, English-only, not localised): see handleAdmin.
 */
export default async function proxy(request: NextRequest) {
  if (isAdminPath(request.nextUrl.pathname)) return handleAdmin(request);
  const response = handleLocale(request);
  await refreshSession(request, response);
  return response;
}

/**
 * 1. Refreshes the session first, so the page renders with the refreshed cookies.
 * 2. Optimistic gate from the verified claims (sign-in → MFA → admin area). Pages, Server
 *    Actions and RLS check again; this only routes people early (ST-08).
 * 3. A strict per-request nonce CSP (Next.js applies the nonce to its own scripts), no caching
 *    anywhere, and no indexing.
 */
async function handleAdmin(request: NextRequest): Promise<NextResponse> {
  const refreshed = NextResponse.next();
  const claims = await refreshSession(request, refreshed);
  const decision = adminGate(request.nextUrl.pathname, viewerFromClaims(claims));

  const isDev = process.env.NODE_ENV !== "production";
  const supabase = originOf(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const nonce = createNonce();
  const csp = buildAdminContentSecurityPolicy({
    nonce,
    isDev,
    httpsOnly: isHttpsOnly(process.env, isDev),
    connectSrc: supabase ? [supabase] : [],
    imgSrc: supabase ? [supabase] : [],
  });

  let response: NextResponse;
  if (decision.action === "redirect") {
    response = NextResponse.redirect(new URL(decision.to, request.url), 303);
  } else {
    // refreshSession has already written any refreshed cookies into the request headers.
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("Content-Security-Policy", csp);
    requestHeaders.set("x-nonce", nonce);
    response = NextResponse.next({ request: { headers: requestHeaders } });
  }

  for (const cookie of refreshed.cookies.getAll()) response.cookies.set(cookie);
  // A file download or the manga sandbox sets its own stricter headers (`default-src 'none'; sandbox`, private,
  // no-store); the proxy's would replace them. It is still gated above.
  const ownHeaders =
    decision.action !== "redirect" && ORIGINAL_DOWNLOAD.test(request.nextUrl.pathname);
  if (!ownHeaders) {
    response.headers.set("Content-Security-Policy", csp);
    response.headers.set(
      "Cache-Control",
      "private, no-cache, no-store, must-revalidate, max-age=0",
    );
  }
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

const ORIGINAL_DOWNLOAD = /^\/admin\/media\/[^/]+\/(?:original|sandbox)$/;

export const config = {
  // All pathnames except API routes, Next internals, Vercel internals, media files (the
  // /media/<id> route authorises every request itself) and files with an extension.
  matcher: "/((?!api|_next|_vercel|media/|.*\\..*).*)",
};
