import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cacheTags } from "@/lib/cache-tags";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { emptyCounts, REACTION_KINDS, type ReactionCounts } from "./schema";

/**
 * A work's public reaction totals (Phase 5 C3), read as `anon` (RLS: published works only) and
 * cached under `engagement:{work id}`; a reader's reaction expires only that tag. A failed read
 * shows no totals rather than breaking the reading page.
 */
export async function getReactionCounts(workId: string): Promise<ReactionCounts> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.engagement(workId));
  const { data, error } = await createSupabasePublicClient()
    .from("work_engagement")
    .select("loved, heartbreaking, thought_provoking, beautiful, emotional")
    .eq("work_id", workId)
    .maybeSingle();
  if (error) throw new Error("Could not load the reactions");
  const counts = emptyCounts();
  for (const kind of REACTION_KINDS) counts[kind] = Math.max(0, data?.[kind] ?? 0);
  return counts;
}
