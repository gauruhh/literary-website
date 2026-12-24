import { docFigures, docToPlainText, parseLiteraryDoc } from "@/lib/content/doc/model";
import { countWords } from "@/lib/content/reading-time";
import { parseCompletion } from "@/features/completion/completion";
import type {
  CollectionSummary,
  CollectionTone,
  ContentLang,
  LiteraryForm,
  PublicationSummary,
} from "@/lib/content/types";

/*
 * Maps published rows (read as `anon`, so RLS has already removed everything unpublished) to
 * the catalogue's card data (Phase 4 R2). Pure, so it is unit-tested without a database.
 * The author's text is never changed: the "opening" is the first block of the published
 * document, split only at its own line breaks; cards clamp it with CSS.
 */

export type CatalogueWorkRow = {
  id: string;
  slug: string;
  kind: string;
  lang: string;
  title: string | null;
  excerpt: string | null;
  published_at: string | null;
  featured_rank: number | null;
  /** The text source of a public work; always null for a protected work (C7). */
  published_doc: unknown;
  /** Published chapters of a public work; null for a protected work (D5). */
  chapter_count: number | null;
  /** C7: a protected work is listed with its approved catalogue fields only. */
  access_level?: "public" | "protected";
  /** D5: absent until migration 18 is applied; then null, "ongoing" or "complete". */
  completion?: unknown;
};

export type CatalogueCollectionRow = {
  id: string;
  slug: string;
  kind: "collection" | "series";
  lang: string;
  title: string;
  /** The owner-written, published description (also searchable, FR-22). */
  description?: string | null;
  collection_items: { works: { kind: string; title: string | null } | null }[];
};

export type Catalogue = {
  /** Newest first. */
  works: PublicationSummary[];
  /** The author's favourites (D3: ranked by the author), in display order; empty if none. */
  selected: PublicationSummary[];
  collections: CollectionSummary[];
};

const FORM_OF_KIND: Record<string, LiteraryForm> = {
  poem: "poetry",
  story: "stories",
  essay: "writings",
  pdf: "writings",
  manga: "manga",
  illustrated: "manga",
};

export const formOf = (kind: string): LiteraryForm => FORM_OF_KIND[kind] ?? "writings";

/** Card language: a mixed-language work is presented (and counted) as Nepali. */
export const cardLang = (lang: string): ContentLang => (lang === "en" ? "en" : "ne");

/** The first block of the published text, as authored, split at its own line breaks. */
export function openingLines(doc: unknown, excerpt: string | null): string[] {
  if (excerpt && excerpt.trim()) return excerpt.split(/\r?\n/);
  const parsed = parseLiteraryDoc(doc);
  if (!parsed.ok) return [];
  // Captions are not the opening of a work (FR-07): images are skipped.
  return firstStanza(docToPlainText(parsed.doc, { captions: false }).split("\n"));
}

const blank = (line: string) => line.trim() === "";

/**
 * The first stanza: blank lines before it are skipped, and it ends at the next blank line (a
 * line of only spaces counts as blank). The lines themselves are returned exactly as authored,
 * indentation included.
 */
export function firstStanza(lines: readonly string[]): string[] {
  const start = lines.findIndex((line) => !blank(line));
  if (start < 0) return [];
  const end = lines.findIndex((line, index) => index > start && blank(line));
  return lines.slice(start, end < 0 ? undefined : end);
}

/**
 * A poem's preview in the poetry list (P7-5 Batch B, owner 2026-12-17): the first one or two
 * lines of the owner's excerpt or, without one, of the first stanza. A one-line stanza gives
 * one line; nothing is joined, trimmed or added. A protected work's catalogue entry carries no
 * text of the work (C7), so its preview can only come from the owner's public description.
 */
export function poemPreview(work: { form: LiteraryForm; opening: readonly string[] }): string[] {
  return work.form === "poetry" ? firstStanza(work.opening).slice(0, 2) : [];
}

export function toPublication(row: CatalogueWorkRow): PublicationSummary | null {
  if (!row.title || !row.published_at) return null;
  const form = formOf(row.kind);
  const lang = cardLang(row.lang);
  const completion = parseCompletion(row.completion);
  const chapterCount = row.chapter_count ?? 0;
  const parsed = parseLiteraryDoc(row.published_doc);
  // Reading time only where the whole work is this document (no chapters, not pictures).
  const wordCount =
    chapterCount === 0 && form !== "manga" && parsed.ok
      ? countWords(docToPlainText(parsed.doc), lang)
      : undefined;
  const figureCount =
    wordCount !== undefined && parsed.ok ? docFigures(parsed.doc).length : undefined;
  return {
    id: row.id,
    slug: row.slug,
    form,
    lang,
    title: row.title,
    opening: form === "manga" ? [] : openingLines(row.published_doc, row.excerpt),
    publishedOn: row.published_at.slice(0, 10),
    wordCount,
    ...(figureCount ? { figureCount } : {}),
    chapterCount: chapterCount > 0 ? chapterCount : undefined,
    href: `/works/${row.slug}`,
    isPlaceholder: false,
    ...(row.access_level === "protected" ? { isProtected: true } : {}),
    ...(completion ? { completion } : {}),
  };
}

const TONES: readonly CollectionTone[] = ["ink", "sepia", "parchment", "night"];

/**
 * Collections to browse (home, the Collections & Series index, the form pages): only those
 * with at least one listed work, so none is filed under a form it has no work in and no card
 * leads to an empty page. Search still finds every published collection (FR-22).
 */
export function browsableCollections<T extends { workCount: number }>(collections: T[]): T[] {
  return collections.filter((collection) => collection.workCount > 0);
}

export function toCollection(row: CatalogueCollectionRow, index: number): CollectionSummary {
  const works = row.collection_items
    .map((item) => item.works)
    .filter((work): work is { kind: string; title: string } => Boolean(work?.title));
  // The collection's form is the form most of its works share (poetry when empty).
  const tally = new Map<LiteraryForm, number>();
  for (const work of works) tally.set(formOf(work.kind), (tally.get(formOf(work.kind)) ?? 0) + 1);
  const form = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "poetry";
  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    form,
    lang: cardLang(row.lang),
    title: row.title,
    ...(row.description?.trim() ? { description: row.description } : {}),
    workCount: works.length,
    tone: TONES[index % TONES.length]!,
    href: `/collections/${row.slug}`,
    isPlaceholder: false,
  };
}

/**
 * The author's favourites (D3, owner decisions Q1 and Q2, 2026-12-16): the works the author
 * ranked (featured_rank), in rank order, at most three. Nothing ranked means no favourites:
 * the home page hides the section and never fills it with other works.
 */
export function selectedWorks(
  works: readonly PublicationSummary[],
  ranks: ReadonlyMap<string, number>,
  count = 3,
): PublicationSummary[] {
  return works
    .filter((work) => ranks.has(work.id))
    .sort((a, b) => ranks.get(a.id)! - ranks.get(b.id)!)
    .slice(0, count);
}
