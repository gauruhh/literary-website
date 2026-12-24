import { z } from "zod";
import type { Catalogue } from "@/features/catalogue/catalogue";
import type { CollectionSummary, PublicationSummary } from "@/lib/content/types";

/*
 * D10 search filters (owner decision Q11, 2026-12-16; P7-4), revised in P7-5 E3 (owner,
 * 2026-12-18, SEARCH-03): one control remains.
 *   - `show`: All, Poetry, Stories, Writings, Manga or Collections (one row of chips). A form
 *     narrows both works and collections to that form; Collections shows collections only.
 *   - The language row is removed: every search covers both languages. An old address with
 *     `lang=` still opens normally; the parameter is ignored and left out of new links.
 * `show` is checked against an allow-list; a repeated parameter uses its first value, like `q`;
 * anything else reads as "all", never as an error. Filtering happens before scoring, over the
 * same in-memory index (no database query, no new field), so it cannot reveal anything the
 * unfiltered search would not.
 */
export const SHOW_VALUES = [
  "all",
  "poetry",
  "stories",
  "writings",
  "manga",
  "collections",
] as const;

export type SearchShow = (typeof SHOW_VALUES)[number];
export type SearchFilters = { show: SearchShow };

export const NO_FILTERS: SearchFilters = { show: "all" };

const firstOf = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .unknown()
    .transform((value) => (Array.isArray(value) ? value[0] : value))
    .pipe(z.enum(values).catch(values[0]));

const schema = z.object({ show: firstOf(SHOW_VALUES) });

/** Any other parameter (such as an old `lang`) is ignored. */
export function parseFilters(params: { show?: unknown }): SearchFilters {
  const parsed = schema.safeParse({ show: params.show });
  return parsed.success ? parsed.data : NO_FILTERS;
}

export function filterWorks(
  works: readonly PublicationSummary[],
  filters: SearchFilters,
): PublicationSummary[] {
  if (filters.show === "collections") return [];
  return works.filter((work) => filters.show === "all" || work.form === filters.show);
}

export function filterCollections(
  collections: readonly CollectionSummary[],
  filters: SearchFilters,
): CollectionSummary[] {
  return collections.filter(
    (collection) =>
      filters.show === "all" || filters.show === "collections" || collection.form === filters.show,
  );
}

/** The catalogue narrowed to the filters (search runs only over what is left). */
export function filterCatalogue(catalogue: Catalogue, filters: SearchFilters): Catalogue {
  return {
    ...catalogue,
    works: filterWorks(catalogue.works, filters),
    collections: filterCollections(catalogue.collections, filters),
  };
}

/** The address of the search page with these filters and query; defaults are left out. */
export function searchHref(query: string, filters: SearchFilters): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (filters.show !== "all") params.set("show", filters.show);
  const tail = params.toString();
  return tail ? `/search?${tail}` : "/search";
}

/** Works shown when nothing has been searched yet (newest first, within the filter). */
export const RECENT_SHOWN = 6;

/**
 * Where "See all" leads from the start state (SEARCH-05), or null when there is nothing more to
 * see: only when more than six eligible works exist. All: Recently published; a form: its
 * catalogue. Collections already shows every collection.
 */
export function seeAllHref(show: SearchShow, eligibleWorks: number): string | null {
  if (show === "collections" || eligibleWorks <= RECENT_SHOWN) return null;
  return show === "all" ? "/latest" : `/${show}`;
}
