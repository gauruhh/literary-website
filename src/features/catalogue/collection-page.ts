import type { CollectionTone, PublicationSummary } from "@/lib/content/types";
import { estimateReadingMinutes } from "@/lib/content/reading-time";
import { browsableCollections, cardLang, formOf, type Catalogue } from "./catalogue";

/*
 * The opening of a collection or series page (P7-5 Batch B, owner 2026-12-17): the author's
 * entries in the author's order, each shown with the catalogue's fields. Pure, so the rules are
 * unit-tested.
 */

export type CollectionEntryInput = {
  id: string;
  work: { slug: string; title: string; kind: string; lang: string } | null;
};

export type CollectionEntry = {
  work: PublicationSummary;
  /** False when only the address and title are known (the catalogue could not be read). */
  detailed: boolean;
};

/**
 * Each entry from the catalogue (an allow-list of fields: a protected work shows its title,
 * date and lock, never its text, C7). Without the catalogue, a public entry falls back to its
 * title and address; a protected entry is then left out, as before Batch B. Entries the
 * catalogue does not list and RLS does not show (drafts, Trash, unreleased) never appear:
 * RLS already omits them from the collection.
 */
export function collectionEntries(
  entries: readonly CollectionEntryInput[],
  catalogue: Pick<Catalogue, "works"> | null,
): CollectionEntry[] {
  const listed = new Map(catalogue?.works.map((work) => [work.id, work]) ?? []);
  const result: CollectionEntry[] = [];
  for (const entry of entries) {
    const known = listed.get(entry.id);
    if (known) {
      result.push({ work: known, detailed: true });
    } else if (entry.work) {
      result.push({
        detailed: false,
        work: {
          id: entry.id,
          slug: entry.work.slug,
          form: formOf(entry.work.kind),
          lang: cardLang(entry.work.lang),
          title: entry.work.title,
          opening: [],
          publishedOn: "",
          href: `/works/${entry.work.slug}`,
          isPlaceholder: false,
        },
      });
    }
  }
  return result;
}

/**
 * Where "Start reading" goes: the first entry, in the author's order, that every visitor can
 * open. A protected work needs its key, so it is skipped; with no such entry there is no
 * button.
 */
export function startReadingHref(entries: readonly CollectionEntry[]): string | null {
  return entries.find((entry) => !entry.work.isProtected && entry.work.href)?.work.href ?? null;
}

const TEXT_KINDS = new Set(["poem", "story", "essay"]);

/**
 * COL-01: the reading time of the whole collection, or null unless every listed entry is a
 * public text with a known time. Manga, PDFs, picture-only and protected works are never
 * guessed. `chaptered` gives the minutes of works in chapters, by address.
 */
export function collectionMinutes(
  entries: readonly CollectionEntry[],
  kinds: ReadonlyMap<string, string>,
  chaptered: ReadonlyMap<string, number | null>,
): number | null {
  let total = 0;
  for (const { work, detailed } of entries) {
    if (!detailed || work.isProtected || !TEXT_KINDS.has(kinds.get(work.id) ?? "")) return null;
    const minutes = work.chapterCount
      ? chaptered.get(work.slug)
      : work.wordCount
        ? estimateReadingMinutes(work)
        : null;
    if (!minutes) return null;
    total += minutes;
  }
  return total || null;
}

/**
 * COL-02/03: up to two other collections with listed works: those after this one in the
 * catalogue's order first, then round to the newest, so neighbouring pages suggest others.
 */
export function otherCollections<T extends { id: string; workCount: number }>(
  collections: readonly T[],
  id: string,
  count = 2,
): T[] {
  const at = collections.findIndex((collection) => collection.id === id);
  const ordered = [...collections.slice(at + 1), ...collections.slice(0, Math.max(at, 0))];
  return browsableCollections(ordered).slice(0, count);
}

/** The collection's tone and form as its catalogue card shows them (ink and poetry by default). */
export function collectionLook(
  id: string,
  catalogue: Pick<Catalogue, "collections"> | null,
): { tone: CollectionTone } {
  return { tone: catalogue?.collections.find((c) => c.id === id)?.tone ?? "ink" };
}
