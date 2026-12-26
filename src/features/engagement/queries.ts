import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cacheTags } from "@/lib/cache-tags";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { emptyCounts, REACTION_KINDS, type ReactionCounts } from "./kinds";

/**
 * A work's public reaction totals (Phase 5 C3), read as `anon` (RLS: published works only) and
 * cached under `engagement:{work id}`; a reader's reaction expires only that tag. A failed read
 * shows no totals rather than breaking the reading page.
 */
export async function getReactionCounts(workId: string): Promise<ReactionCounts> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.engagement(workId));
  return readCounts(createSupabasePublicClient(), workId);
}

/**
 * C7: a protected work's totals, read per request with the reader's own session (RLS: only
 * with access). Never cached, so no shared entry ever holds them.
 */
export async function getReadableReactionCounts(workId: string): Promise<ReactionCounts> {
  return readCounts(await createSupabaseServerClient(), workId);
}

/** The totals as `client` may read them (RLS decides). */
export async function readCounts(
  client: SupabaseClient<Database>,
  workId: string,
): Promise<ReactionCounts> {
  const { data, error } = await client
    .from("work_engagement")
    .select("loved, heartbreaking, thought_provoking, beautiful, emotional")
    .eq("work_id", workId)
    .maybeSingle();
  if (error) throw new Error("Could not load the reactions");
  const counts = emptyCounts();
  for (const kind of REACTION_KINDS) counts[kind] = Math.max(0, data?.[kind] ?? 0);
  return counts;
}
