import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/**
 * Phase 1: locale routing only (`/` → `/ne`, unknown prefixes handled by next-intl).
 * Phase 2 composes Supabase session refresh and the optimistic /admin gate here.
 * Security headers are set in next.config.ts so they also apply to static assets.
 */
export default createMiddleware(routing);

export const config = {
  // All pathnames except API routes, Next internals, Vercel internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
