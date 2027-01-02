/*
 * What the account forms and their Server Actions share, without the validation library, so the
 * forms do not carry it to the browser.
 */

/** The keys of the messages the forms show (messages/*.json, namespace "Account"). */
export type AccountMessageKey =
  | "invalidInput"
  | "passwordRule"
  | "passwordsDiffer"
  | "signInFailed"
  | "rateLimited"
  | "unavailable"
  | "checkEmail"
  | "resetSent"
  | "ageMissing"
  | "failed";

/** The fields a refused form can point at. */
export type AccountField = "displayName" | "email" | "password" | "confirm" | "age";

/** An account page's address with the reading page to return to, if there is one. */
export function withReturn(href: string, next: string | undefined): string {
  return next ? `${href}${href.includes("?") ? "&" : "?"}next=${encodeURIComponent(next)}` : href;
}
