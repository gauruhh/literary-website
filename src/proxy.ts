import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { SOCIAL } from "./config/site";
import { routing } from "./i18n/routing";
import { accountGate } from "./lib/auth/account-gate";
import { adminGate, isAdminPath } from "./lib/auth/admin-gate";
import { viewerFromClaims } from "./lib/auth/claims";
import {
  buildAdminContentSecurityPolicy,
  createNonce,
  isHttpsOnly,
  originOf,
} from "./lib/security/headers";
import { hasSupabaseEnv, readPublicEnv } from "./lib/env";
import { parsePublicAddress, publicAddressExists } from "./lib/reading/public-address";
import { refreshSession } from "./lib/supabase/proxy";
import { BEACON_PATH } from "./features/analytics/beacon";
import { TOPICS } from "./features/help/topics";

const handleLocale = createMiddleware(routing);

/**
 * Public pages:
 *   1. Locale routing (`/` → `/ne`; unknown prefixes handled by next-intl).
 *   2. Real 404s for reading addresses (OI-26): a work, chapter or collection that RLS does
 *      not show `anon` is rewritten to the static not-found route before its page streams.
 *   3. Supabase session refresh, only when an auth cookie is present (anonymous reading does
 *      no auth work and stays cacheable).
 *   Their security headers, including the static CSP, are set in next.config.ts.
 *
 * Admin area (`/admin`, English-only, not localised): see handleAdmin.
 */
export default async function proxy(request: NextRequest) {
  if (isSpecimenPath(request.nextUrl.pathname)) return handleSpecimen();
  if (isAdminPath(request.nextUrl.pathname)) return handleAdmin(request);
  if (request.nextUrl.pathname === BEACON_PATH) return handleOwnRoute(request);
  if (GO_PATH.test(request.nextUrl.pathname)) return handleOwnRoute(request);
  if (UNKNOWN_PATH.test(request.nextUrl.pathname)) return notFoundPage(request);
  if (ACCOUNT_PATH.test(request.nextUrl.pathname)) return handleAccount(request);
  const missing = await missingReadingAddress(request);
  const response = missing ?? handleLocale(request);
  await refreshSession(request, response);
  return response;
}

/**
 * The 404 response for a reading address that does not exist publicly, or null. The rewrite
 * target is the locale's catch-all route, whose `notFound()` runs before anything streams, so
 * the localised not-found page is sent with status 404. When the lookup cannot answer, the page
 * renders as before (fail open: its own reads still show nothing unpublished).
 */
async function missingReadingAddress(request: NextRequest): Promise<NextResponse | null> {
  const address = parsePublicAddress(request.nextUrl.pathname);
  if (!address || !hasSupabaseEnv()) return null;
  const env = readPublicEnv();
  const existence = await publicAddressExists(address, {
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    key: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  return existence === "missing" ? notFoundPage(request) : null;
}

function notFoundPage(request: NextRequest): NextResponse {
  const locale = request.nextUrl.pathname.startsWith("/en/") ? "en" : "ne";
  const target = new URL(`/${locale}/_missing`, request.url);
  const response = NextResponse.rewrite(target, { status: 404 });
  // Set here, not left to the page: the not-found page may be served from the prerender cache
  // without any Cache-Control, and a 404 without one may be cached heuristically by shared
  // caches (RFC 9111), which would hide a work after it is published.
  response.headers.set("Cache-Control", "private, no-cache, no-store, max-age=0, must-revalidate");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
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

/**
 * Reader account pages (`/ne/account/...`, `/en/account/...`; Phase 5 C1), and since 2026-12-28
 * the contact page, the sign-in prompt before the author's pages elsewhere, and Help & Support
 * (open to everyone; what is typed there must never be cached). Rendered per request
 * by their own root layout, so, like the admin area, they get a strict per-request nonce CSP,
 * are never cached and never indexed (ADR-013). Pages opened on the way to somewhere else are
 * redirected here (accountGate); each page still checks the session itself, and RLS decides every
 * read and write.
 */
async function handleAccount(request: NextRequest): Promise<NextResponse> {
  const refreshed = NextResponse.next();
  const claims = await refreshSession(request, refreshed);

  // Never a form being sent: its Server Action answers for itself.
  if ((request.method === "GET" || request.method === "HEAD") && hasSupabaseEnv()) {
    const to = accountGate(request.nextUrl, viewerFromClaims(claims));
    if (to) {
      const response = NextResponse.redirect(new URL(to, request.url), 303);
      for (const cookie of refreshed.cookies.getAll()) response.cookies.set(cookie);
      response.headers.set("Cache-Control", PRIVATE);
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
      return response;
    }
  }

  const isDev = process.env.NODE_ENV !== "production";
  const supabase = originOf(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const nonce = createNonce();
  const csp = buildAdminContentSecurityPolicy({
    nonce,
    isDev,
    httpsOnly: isHttpsOnly(process.env, isDev),
    connectSrc: supabase ? [supabase] : [],
    imgSrc: supabase ? [supabase] : [],
    selfFrames: false,
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);
  requestHeaders.set("x-nonce", nonce);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  for (const cookie of refreshed.cookies.getAll()) response.cookies.set(cookie);
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Cache-Control", PRIVATE);
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

/**
 * The analytics intake (`/v`, Phase 6) and the way to the author's pages elsewhere
 * (`/go/<network>`): no locale routing. A signed-in reader's session is refreshed here, as on any
 * page, so the route can verify it without rotating the refresh token itself; anonymous visitors
 * (no auth cookie) cause no auth work at all. The routes add no cookie of their own.
 */
async function handleOwnRoute(request: NextRequest): Promise<NextResponse> {
  const refreshed = NextResponse.next();
  await refreshSession(request, refreshed);
  // refreshSession has already written any refreshed cookies into the request headers.
  const response = NextResponse.next({ request: { headers: new Headers(request.headers) } });
  for (const cookie of refreshed.cookies.getAll()) response.cookies.set(cookie);
  return response;
}

/**
 * Phase 7 design specimens (P7-1): a development-only route that exists only when the app was
 * built and started with DESIGN_SPECIMENS=1 (next.config.ts). Without the flag this never
 * matches, and /specimen is locale-routed like any unknown address (then 404).
 */
function isSpecimenPath(pathname: string): boolean {
  return (
    process.env.DESIGN_SPECIMENS === "1" &&
    (pathname === "/specimen" || pathname.startsWith("/specimen/"))
  );
}

function handleSpecimen(): NextResponse {
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

const PRIVATE = "private, no-cache, no-store, must-revalidate, max-age=0";

/** The account, the pages for readers with an account (contact, the way elsewhere), and help. */
const ACCOUNT_PATH = /^\/(?:ne|en)\/(?:(?:account|help)(?:\/|$)|contact\/?$|go\/)/;

const GO_PATH = new RegExp(`^/go/(?:${SOCIAL.join("|")})/?$`);
/** Pages with a fixed list of names, asked for another one: a real 404, not a page saying so. */
const UNKNOWN_PATH = new RegExp(
  `^/(?:ne|en)/(?:go(?:/(?!(?:${SOCIAL.join("|")})/?$)|$)|help/(?!(?:${TOPICS.join("|")})?/?$))`,
);

const ORIGINAL_DOWNLOAD = /^\/admin\/media\/[^/]+\/(?:original|sandbox)$/;

export const config = {
  // All pathnames except API routes, Next internals, Vercel internals, media files (the
  // /media/<id> route authorises every request itself), email links (/auth/confirm sets its own
  // headers and must not get a locale prefix) and files with an extension.
  matcher: "/((?!api|_next|_vercel|media/|auth/|.*\\..*).*)",
};
