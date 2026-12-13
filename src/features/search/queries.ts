import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cacheTags } from "@/lib/cache-tags";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { buildSearchIndex, type SearchIndex } from "./entries";

/** Same bound as the catalogue read (src/features/catalogue/queries.ts). */
const MAX_WORKS = 500;

/**
 * FR-22: the search index, read as `anon` without cookies (RLS and the catalogue function's
 * allow-list decide what exists) and cached under the `catalogue` tag. Every action that
 * publishes, unpublishes, moves to Trash, restores, changes a work's access level or edits a
 * collection expires that tag, so the next search no longer finds what was withdrawn.
 *
 * Only catalogue fields are selected: never `opening_doc` or `chapter_count` (and the function
 * returns them as null for protected works anyway). A failed read throws, so it is never cached.
 */
export async function getSearchIndex(): Promise<SearchIndex> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.catalogue);

  const supabase = createSupabasePublicClient();
  const [works, collections] = await Promise.all([
    supabase
      .rpc("catalogue_works", {})
      .select("id, kind, lang, title, subtitle, excerpt, published_at")
      .limit(MAX_WORKS),
    supabase
      .from("collections")
      .select("id, kind, lang, title, description, published_at")
      .order("published_at", { ascending: false }),
  ]);
  if (works.error || collections.error) throw new Error("Could not load the search index");
  return buildSearchIndex(works.data, collections.data);
}
