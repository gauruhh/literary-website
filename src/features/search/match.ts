import { normalizeForSearch } from "./normalize";

/*
 * FR-22 search: query parsing, matching and ranking over the cached index (pure; unit-tested).
 * The query never reaches the database: it only filters the in-memory index.
 */

export const SEARCH_LIMITS = {
  /** Raw characters accepted from the address (zod, before normalising). */
  rawMax: 300,
  /** After normalising, in characters (code points). */
  minLength: 2,
  maxLength: 100,
  maxTerms: 8,
  /** Results shown per list (works, collections); the total is always given. */
  maxResults: 50,
} as const;

/** One searchable field, already normalised, with its ranking weight. */
export type SearchField = { text: string; weight: number };

export type SearchEntry = {
  id: string;
  /** ISO time; newer first among equal scores. */
  publishedAt: string;
  /** The normalised title, for the exact-title bonus. */
  title: string;
  fields: readonly SearchField[];
};

export type ParsedQuery = {
  terms: string[];
  /** The terms joined with single spaces (compared with whole titles). */
  normalized: string;
  /** Longer than `maxLength` after normalising: cut at a word boundary where possible. */
  shortened: boolean;
  /** More than `maxTerms` terms: only the first ones are used. */
  termsDropped: boolean;
  /** Fewer than `minLength` characters: nothing is searched. */
  tooShort: boolean;
};

const length = (text: string) => [...text].length;
const QUOTES = /["“”„]/;

/**
 * Splits a raw query into terms: quoted parts are phrases (matched together), the rest are
 * single words. Duplicates are dropped; the order is kept.
 */
export function parseQuery(raw: string): ParsedQuery {
  const parts = [...raw].slice(0, SEARCH_LIMITS.rawMax).join("").split(QUOTES);
  const found: string[] = [];
  parts.forEach((part, index) => {
    const normalized = normalizeForSearch(part);
    if (!normalized) return;
    if (index % 2 === 1) found.push(normalized);
    else found.push(...normalized.split(" "));
  });
  let terms = [...new Set(found)];

  let shortened = [...raw].length > SEARCH_LIMITS.rawMax;
  const kept: string[] = [];
  let used = 0;
  for (const term of terms) {
    const cost = length(term) + (kept.length > 0 ? 1 : 0);
    if (used + cost > SEARCH_LIMITS.maxLength) {
      shortened = true;
      // A single over-long first term is cut to the limit (matching is by substring).
      if (kept.length === 0) kept.push([...term].slice(0, SEARCH_LIMITS.maxLength).join(""));
      break;
    }
    kept.push(term);
    used += cost;
  }
  terms = kept;

  const termsDropped = terms.length > SEARCH_LIMITS.maxTerms;
  if (termsDropped) terms = terms.slice(0, SEARCH_LIMITS.maxTerms);
  const normalized = terms.join(" ");
  return {
    terms,
    normalized,
    shortened,
    termsDropped,
    tooShort: length(normalized) < SEARCH_LIMITS.minLength,
  };
}

/** Bonus when a term begins a word of the field, and when the query is the whole title. */
const WORD_START_BONUS = 2;
const EXACT_TITLE_BONUS = 4;

/**
 * The entry's score, or null when any term is missing (every term must match). Each term adds
 * the weight of the best field it appears in (as the start of a word or anywhere inside one),
 * plus a bonus when it begins a word there.
 */
export function scoreEntry(entry: SearchEntry, query: ParsedQuery): number | null {
  let score = 0;
  for (const term of query.terms) {
    let best = 0;
    for (const field of entry.fields) {
      if (!field.text.includes(term)) continue;
      const atWordStart = ` ${field.text}`.includes(` ${term}`);
      best = Math.max(best, field.weight + (atWordStart ? WORD_START_BONUS : 0));
    }
    if (best === 0) return null;
    score += best;
  }
  if (entry.title === query.normalized) score += EXACT_TITLE_BONUS;
  return score;
}

export type SearchOutcome<T> = { results: T[]; total: number };

/** Matching entries, best first (ties: newest first, then by id), at most `maxResults`. */
export function searchEntries<T extends SearchEntry>(
  entries: readonly T[],
  query: ParsedQuery,
): SearchOutcome<T> {
  if (query.tooShort || query.terms.length === 0) return { results: [], total: 0 };
  const scored: { entry: T; score: number }[] = [];
  for (const entry of entries) {
    const score = scoreEntry(entry, query);
    if (score !== null) scored.push({ entry, score });
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.entry.publishedAt.localeCompare(a.entry.publishedAt) ||
      a.entry.id.localeCompare(b.entry.id),
  );
  return {
    results: scored.slice(0, SEARCH_LIMITS.maxResults).map((item) => item.entry),
    total: scored.length,
  };
}
