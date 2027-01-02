import { readingReturn } from "@/features/reader-auth/schema";
import type { Viewer } from "./claims";

/**
 * Where the reader account area sends people early, decided in the proxy from *verified* JWT
 * claims, like the admin area's gate. Not the security boundary: every page checks the session
 * again, and RLS decides every read and write.
 *
 * These are real HTTP redirects on purpose. One thrown while a page renders stays with that page
 * when the router hides it, and is followed again when the reader comes back to the address: after
 * signing in, someone could be sent round once more (found by the protected journeys, 2026-12-26).
 *
 * - Signed out, on a page of the account → sign in; on a protected work or chapter, or on a page
 *   an email leads to (a reply, a notice, a request) → sign in, and back to it afterwards.
 * - Signed in as a reader, on the sign-in or registration page → the work or chapter they were on
 *   the way to, else their account.
 * - Administrators have no reader account; the pages answer them.
 *
 * Returns the address to go to, or null to show the page.
 */
export function accountGate(url: URL, viewer: Viewer | null): string | null {
  const match = /^\/(ne|en)\/account(?:\/(.+?))?\/?$/.exec(url.pathname);
  if (!match) return null;
  const [, locale, page = ""] = match;
  if (!viewer) {
    const reading = readingReturn(`/${locale}/account/${page}`);
    if (!reading && PRIVATE_PAGES.has(page)) return `/${locale}/account/sign-in`;
    return reading ? `/${locale}/account/sign-in?next=${encodeURIComponent(reading)}` : null;
  }
  if (viewer.isAdmin || (page !== "sign-in" && page !== "sign-up")) return null;
  const next = url.searchParams.getAll("next");
  return (next.length === 1 ? readingReturn(next[0]) : undefined) ?? `/${locale}/account`;
}

const PRIVATE_PAGES = new Set([
  "",
  "profile",
  "preferences",
  "privacy",
  "delete",
  "protected-works",
  "security",
]);
