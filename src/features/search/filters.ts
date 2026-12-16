import { z } from "zod";
import type { Catalogue } from "@/features/catalogue/catalogue";
import type { CollectionSummary, PublicationSummary } from "@/lib/content/types";

/*
 * D10 search filters (owner decision Q11, 2026-12-16; P7-4). The approved search reference has
 * two controls, so there are two parameters (this replaces the proposal's three):
 *   - `show`: All, Poetry, Stories, Writings, Manga or Collections (one row of chips). A form
 *     narrows both works and collections to that form; Collections shows collections only.
 *   - `lang`: any language, Nepali or English (a second row).
 * Each is checked against an allow-list; a repeated parameter uses its first value, like `q`;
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
export const LANG_VALUES = ["all", "ne", "en"] as const;

export type SearchShow = (typeof SHOW_VALUES)[number];
export type SearchLang = (typeof LANG_VALUES)[number];
export type SearchFilters = { show: SearchShow; lang: SearchLang };

export const NO_FILTERS: SearchFilters = { show: "all", lang: "all" };

const firstOf = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .unknown()
    .transform((value) => (Array.isArray(value) ? value[0] : value))
    .pipe(z.enum(values).catch(values[0]));

const schema = z.object({ show: firstOf(SHOW_VALUES), lang: firstOf(LANG_VALUES) });

export function parseFilters(params: { show?: unknown; lang?: unknown }): SearchFilters {
  const parsed = schema.safeParse({ show: params.show, lang: params.lang });
  return parsed.success ? parsed.data : NO_FILTERS;
}

const sameLang = (lang: SearchLang, value: string) => lang === "all" || value === lang;

export function filterWorks(
  works: readonly PublicationSummary[],
  filters: SearchFilters,
): PublicationSummary[] {
  if (filters.show === "collections") return [];
  return works.filter(
    (work) =>
      (filters.show === "all" || work.form === filters.show) && sameLang(filters.lang, work.lang),
  );
}

export function filterCollections(
  collections: readonly CollectionSummary[],
  filters: SearchFilters,
): CollectionSummary[] {
  return collections.filter(
    (collection) =>
      (filters.show === "all" ||
        filters.show === "collections" ||
        collection.form === filters.show) &&
      sameLang(filters.lang, collection.lang),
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
  if (filters.lang !== "all") params.set("lang", filters.lang);
  const tail = params.toString();
  return tail ? `/search?${tail}` : "/search";
}
