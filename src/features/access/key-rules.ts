/*
 * Access-key rules (Phase 5 C7, decision D6), mirrored from the database's
 * private.check_access_key() for immediate feedback in the administrator's form. The database
 * is authoritative: it applies the same rules again and refuses anything else.
 *
 * Characters are Unicode code points after NFC normalisation; bcrypt reads at most 72 bytes of
 * UTF-8, so a longer key is refused, never silently truncated. A Latin letter, digit or ASCII
 * symbol takes 1 byte; a Devanagari letter or sign takes 3.
 */
export const KEY_MIN_CHARS = 12;
export const KEY_MAX_BYTES = 72;
export const KEY_MIN_DISTINCT = 5;

const LETTER = /[A-Za-zÀ-ɏऀ-ॣॱ-ॿ]/u;
const DIGIT = /[0-9०-९]/u;
const OTHER = /[^A-Za-zÀ-ɏऀ-ॣॱ-ॿ0-9०-९]/u;

export type KeyCounts = { chars: number; bytes: number };

/** Characters (code points after NFC) and UTF-8 bytes, as the database counts them. */
export function keyCounts(raw: string): KeyCounts {
  const key = raw.normalize("NFC");
  return { chars: [...key].length, bytes: new TextEncoder().encode(key).length };
}

export type KeyProblem =
  "empty" | "spaces" | "tooShort" | "tooLong" | "tooFewDistinct" | "oneKind" | "containsWork";

/** The first rule a key breaks, or null. `work` holds the work's slug and title. */
export function keyProblem(
  raw: string,
  work: { slug: string; title: string | null },
): KeyProblem | null {
  if (raw.length === 0) return "empty";
  const key = raw.normalize("NFC");
  if (
    key !== key.replace(/^[ \t\n\r ]+|[ \t\n\r ]+$/gu, "") ||
    /[\u0000-\u001F\u007F]/u.test(key)
  ) {
    return "spaces";
  }
  const { chars, bytes } = keyCounts(key);
  if (chars < KEY_MIN_CHARS) return "tooShort";
  if (bytes > KEY_MAX_BYTES) return "tooLong";
  if (new Set(key).size < KEY_MIN_DISTINCT) return "tooFewDistinct";
  const kinds = [LETTER, DIGIT, OTHER].filter((kind) => kind.test(key)).length;
  if (kinds < 2) return "oneKind";
  const lower = key.toLowerCase();
  const slug = work.slug.toLowerCase();
  const title = (work.title ?? "").toLowerCase();
  if ((slug.length >= 4 && lower.includes(slug)) || (title.length >= 4 && lower.includes(title))) {
    return "containsWork";
  }
  return null;
}

/** The administrator's messages (the admin area is English only). */
export const KEY_PROBLEM_MESSAGES: Record<KeyProblem, string> = {
  empty: "Enter a key.",
  spaces: "A key cannot start or end with a space or contain control characters.",
  tooShort: `A key needs at least ${KEY_MIN_CHARS} characters.`,
  tooLong: `A key can be at most ${KEY_MAX_BYTES} bytes (a Devanagari character takes 3).`,
  tooFewDistinct: `A key needs at least ${KEY_MIN_DISTINCT} different characters.`,
  oneKind: "A key needs two kinds of characters: letters, digits or other characters.",
  containsWork: "A key cannot contain the work's title or address.",
};
