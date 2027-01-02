import "server-only";
import { waiting } from "@/features/moderation/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The administrator's moderation view (Phase 5 C4): reported comments first, then the most
 * recent comments of every status. Read with the administrator's own aal2 session (RLS); the
 * page calls requireAdminPage() first.
 */
export type ModerationComment = {
  id: string;
  workId: string;
  workTitle: string;
  workSlug: string;
  author: string;
  /** For the reader's page in Moderation; null before migration 24. */
  userId: string | null;
  body: string;
  status: "pending" | "approved" | "hidden" | "spam";
  createdAt: string;
  editedAt: string | null;
  reports: { reason: string; createdAt: string }[];
};

const RECENT = 100;

export async function listModeration(): Promise<{
  /** Null: they are in Moderation (migration 24). */
  reported: ModerationComment[] | null;
  recent: ModerationComment[];
}> {
  const supabase = await createSupabaseServerClient();
  const select =
    "id, work_id, user_id, body, status, created_at, edited_at, works(title, slug), profiles!comments_user_id_fkey(display_name), comment_reports(reason, created_at)";
  const [{ moderation }, reported, recent] = await Promise.all([
    waiting(),
    supabase
      .from("comments")
      .select(select.replace("comment_reports(", "comment_reports!inner("))
      .order("created_at", { ascending: false }),
    supabase
      .from("comments")
      .select(select)
      .order("created_at", { ascending: false })
      .limit(RECENT),
  ]);
  if (reported.error || recent.error) {
    throw new Error(`Could not load the comments (${(reported.error ?? recent.error)?.code})`);
  }
  const all = recent.data.map(toComment);
  // From migration 24 a report stays after its case is closed; the open ones are in Moderation.
  return moderation
    ? { reported: null, recent: all.map((comment) => ({ ...comment, reports: [] })) }
    : {
        reported: reported.data.map(toComment).map((comment) => ({ ...comment, userId: null })),
        recent: all.map((comment) => ({ ...comment, userId: null })),
      };
}

type Row = {
  id: string;
  work_id: string;
  user_id: string;
  body: string;
  status: ModerationComment["status"];
  created_at: string;
  edited_at: string | null;
  works: { title: string | null; slug: string } | null;
  profiles: { display_name: string } | null;
  comment_reports: { reason: string | null; created_at: string }[];
};

function toComment(value: unknown): ModerationComment {
  const row = value as Row;
  return {
    id: row.id,
    workId: row.work_id,
    // Unpublished works have no public title yet: show their web address.
    workTitle: row.works?.title ?? row.works?.slug ?? "",
    workSlug: row.works?.slug ?? "",
    author: row.profiles?.display_name ?? "",
    userId: row.user_id,
    body: row.body,
    status: row.status,
    createdAt: row.created_at,
    editedAt: row.edited_at,
    reports: row.comment_reports.map((report) => ({
      reason: report.reason ?? "",
      createdAt: report.created_at,
    })),
  };
}
