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
    // C7: every listed work through the catalogue function (an allow-list of fields; no text
    // and no chapter information for protected works), newest first.
    supabase.rpc("catalogue_works", {}).limit(MAX_WORKS),
    supabase
      .from("collections")
      .select(
        "id, slug, kind, lang, title, description, collection_items(work_id, works(kind, title))",
      )
      .order("published_at", { ascending: false }),
  ]);
  if (works.error || collections.error) throw new Error("Could not load the catalogue");

  const rows: CatalogueWorkRow[] = works.data.map((work) => ({
    id: work.id,
    slug: work.slug,
    kind: work.kind,
    lang: work.lang,
    title: work.title,
    excerpt: work.excerpt ?? null,
    published_at: work.published_at,
    featured_rank: work.featured_rank ?? null,
    published_doc: work.access_level === "public" ? work.opening_doc : null,
    chapter_count: work.access_level === "public" ? (work.chapter_count ?? 0) : null,
    access_level: work.access_level,
    // D5: present once migration 18 is applied (undefined before it: "not set").
    completion: work.completion,
  }));
  const listed = new Map(rows.map((row) => [row.id, { kind: row.kind, title: row.title }]));
  // Newest first, by the full publication time (the query's order).
  const published = rows.map(toPublication).filter((work) => work !== null);
  const ranks = new Map(
    rows.filter((row) => row.featured_rank !== null).map((row) => [row.id, row.featured_rank!]),
  );
  return {
    works: published,
    selected: selectedWorks(published, ranks),
    // A protected work's row is not readable here (C7), so its embed is empty: the catalogue
    // fields from the allow-listed function stand in.
    collections: (
      collections.data as unknown as (Omit<CatalogueCollectionRow, "collection_items"> & {
        collection_items: (CatalogueCollectionRow["collection_items"][number] & {
          work_id: string;
        })[];
      })[]
    )
      .map((collection) => ({
        ...collection,
        collection_items: collection.collection_items.map((item) => ({
          works: item.works ?? listed.get(item.work_id) ?? null,
        })),
      }))
      .map(toCollection),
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
