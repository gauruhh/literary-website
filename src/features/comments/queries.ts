import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cacheTags } from "@/lib/cache-tags";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * A work's public comments (Phase 5 C4), read as `anon`: RLS returns only public (`approved`)
 * comments of published works, so hidden, spam and held comments never reach a shared cache.
 * Cached under the work's engagement tag; every comment action expires it. Authors are shown
 * by display name only (no account ids in the page). The author embed names its foreign key:
 * `comment_reports` also links comments to profiles, so an unnamed embed is ambiguous (PGRST201).
 */
export type PublicComment = {
  id: string;
  parentId: string | null;
  author: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
};

export type WorkComments = { enabled: boolean; comments: PublicComment[] };

const LIMIT = 300;

export async function getWorkComments(workId: string): Promise<WorkComments> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.engagement(workId));
  return readComments(createSupabasePublicClient(), workId);
}

/**
 * C7: a protected work's comments, read per request with the reader's own session (RLS: only
 * with access). Never cached, so no shared entry ever holds them.
 */
export async function getReadableWorkComments(workId: string): Promise<WorkComments> {
  return readComments(await createSupabaseServerClient(), workId);
}

async function readComments(
  client: SupabaseClient<Database>,
  workId: string,
): Promise<WorkComments> {
  const [work, comments] = await Promise.all([
    client.from("works").select("comments_enabled").eq("id", workId).maybeSingle(),
    client
      .from("comments")
      .select(
        "id, parent_id, body, created_at, edited_at, profiles!comments_user_id_fkey(display_name)",
      )
      .eq("work_id", workId)
      .eq("status", "approved")
      .order("created_at", { ascending: true })
      .limit(LIMIT),
  ]);
  // Production shows only a digest; the code identifies the cause in the server log.
  if (work.error || comments.error) {
    throw new Error(`Could not load the comments (${(work.error ?? comments.error)?.code})`);
  }
  return {
    enabled: work.data?.comments_enabled === true,
    comments: comments.data.map((row) => ({
      id: row.id,
      parentId: row.parent_id,
      author: row.profiles?.display_name ?? "",
      body: row.body,
      createdAt: row.created_at,
      editedAt: row.edited_at,
    })),
  };
}
