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
 * by display name and picture only (no account ids in the page). The author embed names its foreign key:
 * `comment_reports` also links comments to profiles, so an unnamed embed is ambiguous (PGRST201).
 */
export type PublicComment = {
  id: string;
  parentId: string | null;
  author: string;
  /** The comment to ask for its author's picture by (the newest here by them); null without one. */
  avatar: string | null;
  body: string;
  createdAt: string;
  editedAt: string | null;
  /**
   * Only its place is known: hidden while the author reviews it (migration 24), or deleted by its
   * writer while others' replies stay (migration 27).
   */
  place?: "review" | "gone";
};

/**
 * `comments` are newest first. `total` counts every public comment of the work; it is larger
 * than the comments read only on a work with more than `LIMIT` of them.
 */
export type WorkComments = { enabled: boolean; total: number; comments: PublicComment[] };

/**
 * The newest comments read (owner, 2026-12-17: the newest, not the oldest, so a busy work never
 * loses its latest comments). A reply is always newer than its comment, so every reply of a
 * comment in this window is in it too; a comment older than the window whose reply is in it is
 * read separately, so no reply shown ever loses its comment.
 */
export const LIMIT = 300;
/** Ids per request when reading those comments (keeps the request's address short). */
const PARENTS_PER_REQUEST = 100;
const COLUMNS =
  "id, parent_id, body, created_at, edited_at, profiles!comments_user_id_fkey(display_name, avatar_path)";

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
  const [work, comments, placeholders] = await Promise.all([
    client.from("works").select("comments_enabled").eq("id", workId).maybeSingle(),
    client
      .from("comments")
      .select(COLUMNS, { count: "exact" })
      .eq("work_id", workId)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(LIMIT),
    // Before migration 24 there are none.
    client.rpc("comment_placeholders", { p_work_id: workId }),
  ]);
  // Production shows only a digest; the code identifies the cause in the server log.
  if (work.error || comments.error) {
    throw new Error(`Could not load the comments (${(work.error ?? comments.error)?.code})`);
  }
  const places = placeholders.data ?? [];
  const hidden = places.filter((row) => !row.replies);
  // A deleted comment stands only where a reply to it is shown; the reply itself has no comment.
  const present = new Set([...comments.data, ...hidden].map((row) => row.id));
  const gone = places.filter((row) => row.replies?.some((id) => present.has(id)));
  const answers = new Map(gone.flatMap((row) => row.replies.map((id) => [id, row.id] as const)));
  const loaded = new Set([...comments.data, ...hidden].map((row) => row.id));
  const missing = [
    ...new Set(
      comments.data.flatMap((row) =>
        row.parent_id && !loaded.has(row.parent_id) ? [row.parent_id] : [],
      ),
    ),
  ];
  const parents = [];
  for (let start = 0; start < missing.length; start += PARENTS_PER_REQUEST) {
    // RLS returns a parent only while it is public; a reply to a hidden one stands alone.
    const result = await client
      .from("comments")
      .select(COLUMNS)
      .eq("work_id", workId)
      .eq("status", "approved")
      .in("id", missing.slice(start, start + PARENTS_PER_REQUEST));
    if (result.error) throw new Error(`Could not load the comments (${result.error.code})`);
    parents.push(...result.data);
  }
  const rows = [...comments.data, ...parents].sort(
    (a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
  );
  // The stored path contains the account number: it stays here and is only used to recognise the
  // same author, so that several comments of one person share one picture request.
  const pictures = new Map<string, string>();
  for (const row of rows) {
    const path = row.profiles?.avatar_path;
    if (path && !pictures.has(path)) pictures.set(path, row.id);
  }
  return {
    enabled: work.data?.comments_enabled === true,
    total: comments.count ?? rows.length,
    comments: [
      ...rows.map((row) => ({
        id: row.id,
        parentId: row.parent_id ?? answers.get(row.id) ?? null,
        author: row.profiles?.display_name ?? "",
        avatar: pictures.get(row.profiles?.avatar_path ?? "") ?? null,
        body: row.body,
        createdAt: row.created_at,
        editedAt: row.edited_at,
      })),
      ...[...hidden, ...gone].map((row) => ({
        place: row.replies ? ("gone" as const) : ("review" as const),
        id: row.id,
        parentId: row.parent_id,
        author: "",
        avatar: null,
        body: "",
        createdAt: row.created_at,
        editedAt: null,
      })),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)),
  };
}
