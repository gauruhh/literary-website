import "server-only";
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
  body: string;
  status: "pending" | "approved" | "hidden" | "spam";
  createdAt: string;
  editedAt: string | null;
  reports: { reason: string; createdAt: string }[];
};

const RECENT = 100;

export async function listModeration(): Promise<{
  reported: ModerationComment[];
  recent: ModerationComment[];
}> {
  const supabase = await createSupabaseServerClient();
  const select =
    "id, work_id, body, status, created_at, edited_at, works(title, slug), profiles!comments_user_id_fkey(display_name), comment_reports(reason, created_at)";
  const [reported, recent] = await Promise.all([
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
  return { reported: reported.data.map(toComment), recent: recent.data.map(toComment) };
}

type Row = {
  id: string;
  work_id: string;
  body: string;
  status: ModerationComment["status"];
  created_at: string;
  edited_at: string | null;
  works: { title: string | null; slug: string } | null;
  profiles: { display_name: string } | null;
  comment_reports: { reason: string; created_at: string }[];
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
    body: row.body,
    status: row.status,
    createdAt: row.created_at,
    editedAt: row.edited_at,
    reports: row.comment_reports.map((report) => ({
      reason: report.reason,
      createdAt: report.created_at,
    })),
  };
}
