import type { LiteraryForm, PublicationSummary } from "@/lib/content/types";

/*
 * Read next (Phase 7 P7-5): what follows the ending of a work. The order is fixed by the
 * owner: the next chapter (the chapter pages' own navigation), then the next work in each
 * series or collection that lists this one, then up to two other works of the same form.
 * Everything comes from the catalogue, which lists only published, released works that are
 * not in Trash; a protected work brings only its catalogue fields (C7). Nothing here knows
 * what a reader has read, so nothing is ever called "unread".
 */

/**
 * Up to `count` other works of the same form: those published just before this one first
 * (the catalogue is newest first), wrapping round to the newest, so neighbouring pages
 * suggest different works. Works already offered (the series' next work, translations of
 * this one) are left out.
 */
export function otherWorks(
  works: readonly PublicationSummary[],
  current: { id: string; form: LiteraryForm },
  exclude: ReadonlySet<string> = new Set(),
  count = 2,
): PublicationSummary[] {
  const sameForm = works.filter((work) => work.form === current.form && work.href);
  const at = sameForm.findIndex((work) => work.id === current.id);
  const ordered = at < 0 ? sameForm : [...sameForm.slice(at + 1), ...sameForm.slice(0, at)];
  return ordered.filter((work) => work.id !== current.id && !exclude.has(work.id)).slice(0, count);
}

type WithNeighbours = {
  previous: { slug: string } | null;
  next: { slug: string } | null;
};

/**
 * The series and collections of a work with each neighbouring work offered once (owner,
 * 2026-12-17). A work that several of them have as their next work stays with the first; the
 * next works are kept before any previous work, so a work that one collection has next and
 * another has previous is offered as next. Every collection stays in the list, so each keeps
 * its link to all its works.
 */
export function uniqueNeighbours<T extends WithNeighbours>(collections: readonly T[]): T[] {
  const seen = new Set<string>();
  const once = <N extends { slug: string }>(neighbour: N | null): N | null => {
    if (!neighbour || seen.has(neighbour.slug)) return null;
    seen.add(neighbour.slug);
    return neighbour;
  };
  const next = collections.map((collection) => once(collection.next));
  return collections.map((collection, index) => ({
    ...collection,
    next: next[index],
    previous: once(collection.previous),
  }));
}
