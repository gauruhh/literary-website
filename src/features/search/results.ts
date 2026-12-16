import type { Catalogue } from "@/features/catalogue/catalogue";
import type { CollectionSummary, PublicationSummary } from "@/lib/content/types";
import type { SearchIndex } from "./entries";
import { filterCatalogue, NO_FILTERS, type SearchFilters } from "./filters";
import { searchEntries, type ParsedQuery } from "./match";

export type SearchResults = {
  works: PublicationSummary[];
  worksTotal: number;
  collections: CollectionSummary[];
  collectionsTotal: number;
};

/**
 * Runs a parsed query over the index and returns the catalogue's own cards for the matches.
 * An entry is a result only when the catalogue lists it too (both are read as `anon` and
 * expire together under the `catalogue` tag), so a search never shows anything a listing page
 * would not. The D10 filters narrow the catalogue first, so scores and totals count only what
 * the filters let through.
 */
export function runSearch(
  index: SearchIndex,
  fullCatalogue: Catalogue,
  query: ParsedQuery,
  filters: SearchFilters = NO_FILTERS,
): SearchResults {
  const catalogue = filterCatalogue(fullCatalogue, filters);
  const works = new Map(catalogue.works.map((work) => [work.id, work]));
  const collections = new Map(catalogue.collections.map((item) => [item.id, item]));
  const foundWorks = searchEntries(
    index.works.filter((entry) => works.has(entry.id)),
    query,
  );
  const foundCollections = searchEntries(
    index.collections.filter((entry) => collections.has(entry.id)),
    query,
  );
  return {
    works: foundWorks.results.map((entry) => works.get(entry.id)!),
    worksTotal: foundWorks.total,
    collections: foundCollections.results.map((entry) => collections.get(entry.id)!),
    collectionsTotal: foundCollections.total,
  };
}
