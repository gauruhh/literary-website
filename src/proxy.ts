import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { refreshSession } from "./lib/supabase/proxy";

const handleLocale = createMiddleware(routing);

/**
 * 1. Locale routing (`/` → `/ne`; unknown prefixes handled by next-intl).
 * 2. Supabase session refresh, only when an auth cookie is present (anonymous reading does no
 *    auth work). The optimistic /admin gate arrives with the admin routes in Phase 3.
 * Security headers are set in next.config.ts so they also apply to static assets.
 */
export default async function proxy(request: NextRequest) {
  const response = handleLocale(request);
  return refreshSession(request, response);
}

export const config = {
  // All pathnames except API routes, Next internals, Vercel internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\..*).*)",
};
