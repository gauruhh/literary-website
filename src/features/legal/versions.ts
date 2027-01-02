import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cacheTags } from "@/lib/cache-tags";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { PolicyName } from "./policy";

/** One published version (public.policy_versions, migration 22). Nobody can change it any more. */
export type PolicyVersion = {
  version: string;
  change: string;
  /** Why the 14 days could not be kept, in the words of the author. */
  urgent: string | null;
  summary: { en: string; ne: string };
  text: { en: string; ne: string };
  publishedAt: string;
  effectiveAt: string;
};
export type PolicyState = {
  /** What applies now; null while the policy is still a draft. */
  current: PolicyVersion | null;
  /** Announced, not in force yet. */
  coming: PolicyVersion | null;
  /** Everything published, the newest first. */
  all: PolicyVersion[];
};
const NONE: PolicyState = { current: null, coming: null, all: [] };

/**
 * A policy's published versions, the same for every visitor. Publishing one expires the cache;
 * while a version is waiting for its day the answer is looked at again every five minutes, so it
 * takes effect by itself. Without the table (before migration 22) there is nothing published.
 * Otherwise an hour at most, like every other page: a single server forgets after a restart which
 * of the pages on its disk have expired. "revalidate" equals "expire" on purpose: otherwise the
 * page would tell browsers to show an old copy while they fetch the new one, and Firefox does.
 */
export async function policyState(policy: PolicyName): Promise<PolicyState> {
  "use cache";
  cacheTag(cacheTags.policies);
  if (!hasSupabaseEnv()) {
    cacheLife("hours");
    return NONE;
  }
  const { data, error } = await createSupabasePublicClient()
    .from("policy_versions")
    .select(
      "version, change, urgent_reason, summary_en, summary_ne, text_en, text_ne, published_at, effective_at",
    )
    .eq("policy", policy)
    .order("effective_at", { ascending: false })
    .limit(200);
  const all = (error ? [] : data).map((row): PolicyVersion => ({
    version: row.version,
    change: row.change,
    urgent: row.urgent_reason,
    summary: { en: row.summary_en, ne: row.summary_ne },
    text: { en: row.text_en, ne: row.text_ne },
    publishedAt: row.published_at,
    effectiveAt: row.effective_at,
  }));
  const now = Date.now();
  const current = all.find((version) => Date.parse(version.effectiveAt) <= now) ?? null;
  const coming = all.find((version) => Date.parse(version.effectiveAt) > now) ?? null;
  if (error || coming) cacheLife({ stale: 60, revalidate: 300, expire: 300 });
  else cacheLife({ stale: 60, revalidate: 3600, expire: 3600 });
  return { current, coming, all };
}
