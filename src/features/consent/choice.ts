/**
 * The reader's choice about optional analytics (owner, 2026-12-28), kept in this browser for 12
 * months: `all` is an agreement, `essential` a refusal, and no cookie means nobody has chosen yet,
 * which is never an agreement. The page's own script reads it before it sends anything, and the
 * intake (`/v`) reads it again before it counts anything.
 */
export const CHOICE_COOKIE = "cookie-choice";
export const CHOICE_SECONDS = 365 * 24 * 60 * 60;
/** Told to the page when the choice changes. */
export const CHOICE_EVENT = "cookiechoice";
export const CHOICES = ["all", "essential"] as const;
export type Choice = (typeof CHOICES)[number];

/** The choice in a `Cookie` header or `document.cookie`; null when there is none. */
export function readChoice(cookies: string | null): Choice | null {
  const match = /(?:^|;\s*)cookie-choice=(all|essential)\s*(?:;|$)/.exec(cookies ?? "");
  return match ? (match[1] as Choice) : null;
}
