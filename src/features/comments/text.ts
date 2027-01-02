import type { Refusal } from "@/lib/supabase/refused";

/** What the comment forms need in the browser (no validation library here). */

export const COMMENT_MAX = 4000;

export type CommentError =
  "signIn" | "invalid" | "rateLimited" | "rejected" | "notAllowed" | "failed" | Refusal;

/**
 * Readers write in either language, whatever the work's: a mostly Devanagari comment is
 * marked Nepali (for screen readers and the Devanagari face); others follow the page.
 */
export function commentLang(body: string): "ne" | undefined {
  const letters = body.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return undefined;
  const devanagari = letters.filter((letter) => /\p{Script=Devanagari}/u.test(letter)).length;
  return devanagari * 2 > letters.length ? "ne" : undefined;
}
