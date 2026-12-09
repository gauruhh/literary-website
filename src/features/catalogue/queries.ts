import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { cacheTags } from "@/lib/cache-tags";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import {
  selectedWorks,
  toCollection,
  toPublication,
  type Catalogue,
  type CatalogueCollectionRow,
  type CatalogueWorkRow,
} from "./catalogue";

/** Upper bound for one catalogue read; pagination comes with real volumes. */
const MAX_WORKS = 500;

/**
 * Everything the home and listing pages show, read as `anon` (RLS returns only what is
 * published) and cached under the `catalogue` tag, which every publishing action expires.
 * A failed read throws, so a failure is never cached.
 */
export async function getCatalogue(): Promise<Catalogue> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.catalogue);

  const supabase = createSupabasePublicClient();
  const [works, collections] = await Promise.all([
    supabase
      .from("works")
      .select(
        "id, slug, kind, lang, title, excerpt, published_at, featured_rank, published_doc, work_sections(slug)",
      )
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .order("id")
      .limit(MAX_WORKS),
    supabase
      .from("collections")
      .select("id, slug, kind, lang, title, collection_items(works(kind, title))")
      .order("published_at", { ascending: false }),
  ]);
  if (works.error || collections.error) throw new Error("Could not load the catalogue");

  const rows = works.data as unknown as CatalogueWorkRow[];
  // Newest first, by the full publication time (the query's order).
  const published = rows.map(toPublication).filter((work) => work !== null);
  const ranks = new Map(
    rows.filter((row) => row.featured_rank !== null).map((row) => [row.id, row.featured_rank!]),
  );
  return {
    works: published,
    selected: selectedWorks(published, ranks),
    collections: (collections.data as unknown as CatalogueCollectionRow[]).map(toCollection),
  };
}

/**
 * The catalogue for a request, or null when it cannot be read (the page then says so, instead
 * of failing or caching an empty page). Request time only: pages render it inside Suspense,
 * so their static shell is prerendered without the database.
 */
export async function loadCatalogue(): Promise<Catalogue | null> {
  await connection();
  try {
    return await getCatalogue();
  } catch {
    return null;
  }
}
