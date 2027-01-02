import "server-only";
import { cookies } from "next/headers";
import { siteConfig } from "@/config/site";

/**
 * The key from an email, kept while a guest looks at their request: only in a cookie no script can
 * read, gone with the browser window. It leaves the address at once and never enters the page; the
 * first call from the email carries it, so the hosting's log must not keep queries
 * (docs/security/migrations-21-26-review.md, N6).
 */
const COOKIE = "help-request";
const KEY = /^[0-9a-f]{64}$/;
export const isGuestKey = (value: unknown): value is string =>
  typeof value === "string" && KEY.test(value);

export async function guestKey(): Promise<string | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  return isGuestKey(value) ? value : null;
}
export async function keepGuestKey(key: string) {
  (await cookies()).set(COOKIE, key, {
    httpOnly: true,
    sameSite: "lax",
    secure: siteConfig.url.startsWith("https://"),
    path: "/",
  });
}
export async function forgetGuestKey() {
  (await cookies()).delete(COOKIE);
}
