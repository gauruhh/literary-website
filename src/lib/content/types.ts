/** Literary forms shown in the public site (maps to `work_kind` in DATABASE.md). */
export const LITERARY_FORMS = ["poetry", "stories", "writings", "manga"] as const;
export type LiteraryForm = (typeof LITERARY_FORMS)[number];

/** Language a work is written in (independent of the interface locale). */
export type ContentLang = "ne" | "en";

export type PublicationSummary = {
  id: string;
  slug: string;
  form: LiteraryForm;
  lang: ContentLang;
  title: string;
  /** Opening lines (verse) or opening sentences (prose), preserved exactly as authored. */
  opening: readonly string[];
  /** ISO 8601 date (no time component). */
  publishedOn: string;
  wordCount?: number;
  /** Images in the text (FR-07: 10 seconds each in the reading time). */
  figureCount?: number;
  /** Manga / illustrated works. */
  pageCount?: number;
  /** Multi-chapter stories and manga. */
  chapterCount?: number;
  collectionId?: string;
  /** Where the reading page lives; absent until reading pages exist (Phase 4). */
  href?: string;
  /** Phase 1 fixtures are never real literature. */
  isPlaceholder: boolean;
  /** C7: readable with the work's key only; the card shows a lock and no opening text. */
  isProtected?: boolean;
  /** D5 (migration 18): set by the author for stories and manga; absent when not set. */
  completion?: "ongoing" | "complete";
};

export type CollectionTone = "ink" | "sepia" | "parchment" | "night";

export type CollectionSummary = {
  id: string;
  slug: string;
  kind: "collection" | "series";
  form: LiteraryForm;
  lang: ContentLang;
  title: string;
  /** The owner-written description, as published (shown as a two-line excerpt, D9 Q10). */
  description?: string;
  workCount: number;
  tone: CollectionTone;
  href?: string;
  isPlaceholder: boolean;
};
