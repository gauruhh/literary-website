import type { SearchEntry, SearchField } from "./match";
import { normalizeForSearch } from "./normalize";

/*
 * FR-22: builds the search index from catalogue rows (pure; unit-tested). Only the fields the
 * public catalogue already shows are read, picked one by one, so nothing else can enter the
 * index: no text, no opening lines and no chapter information, for any work (protected works'
 * text is never even fetched: see queries.ts).
 */

/** The allow-listed columns read from `public.catalogue_works()` for search. */
export type SearchWorkRow = {
  id: string;
  kind: string;
  lang: string;
  title: string | null;
  subtitle: string | null;
  /** The owner's description. */
  excerpt: string | null;
  published_at: string | null;
};

/** The columns read from published collections and series (RLS: published only). */
export type SearchCollectionRow = {
  id: string;
  kind: string;
  lang: string;
  title: string;
  description: string | null;
  published_at: string | null;
};

export type SearchIndex = { works: SearchEntry[]; collections: SearchEntry[] };

/** Ranking weights (FR-22 plan, section 3). */
export const WEIGHTS = {
  title: 8,
  collectionTitle: 6,
  subtitle: 5,
  description: 3,
  formOrLanguage: 1,
} as const;

/*
 * Words a reader may type for a form, a kind of collection or a language, in both languages.
 * Matching keywords only, never displayed (the displayed names are in messages/*.json).
 */
const KIND_WORDS: Record<string, string> = {
  poem: "poem poems poetry कविता",
  story: "story stories कथा",
  essay: "essay essays writing writings निबन्ध लेख लेखन",
  pdf: "pdf document writing writings लेख लेखन",
  manga: "manga चित्रकथा",
  illustrated: "illustrated manga चित्रकथा",
  collection: "collection सङ्ग्रह संग्रह",
  series: "series शृङ्खला श्रृंखला",
};
const LANG_WORDS: Record<string, string> = {
  ne: "nepali नेपाली",
  en: "english अङ्ग्रेजी अंग्रेजी",
};

function field(text: string | null, weight: number): SearchField[] {
  const normalized = text ? normalizeForSearch(text) : "";
  return normalized ? [{ text: normalized, weight }] : [];
}

function tags(kind: string, lang: string): SearchField[] {
  const language = LANG_WORDS[lang] ?? `${LANG_WORDS.ne} ${LANG_WORDS.en}`;
  return field(`${KIND_WORDS[kind] ?? ""} ${language}`, WEIGHTS.formOrLanguage);
}

export function workEntry(row: SearchWorkRow): SearchEntry | null {
  if (!row.title || !row.published_at) return null;
  return {
    id: row.id,
    publishedAt: row.published_at,
    title: normalizeForSearch(row.title),
    fields: [
      ...field(row.title, WEIGHTS.title),
      ...field(row.subtitle, WEIGHTS.subtitle),
      ...field(row.excerpt, WEIGHTS.description),
      ...tags(row.kind, row.lang),
    ],
  };
}

export function collectionEntry(row: SearchCollectionRow): SearchEntry {
  return {
    id: row.id,
    publishedAt: row.published_at ?? "",
    title: normalizeForSearch(row.title),
    fields: [
      ...field(row.title, WEIGHTS.collectionTitle),
      ...field(row.description, WEIGHTS.description),
      ...tags(row.kind, row.lang),
    ],
  };
}

export function buildSearchIndex(
  works: readonly SearchWorkRow[],
  collections: readonly SearchCollectionRow[],
): SearchIndex {
  return {
    works: works.map(workEntry).filter((entry) => entry !== null),
    collections: collections.map(collectionEntry),
  };
}
