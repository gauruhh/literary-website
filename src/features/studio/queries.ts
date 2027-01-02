import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * What the dashboard shows besides the works list: counts and recent changes, read with the
 * administrator's own aal2 session (RLS). A number that could not be read is null, never zero.
 */

export type DashboardData = {
  /** The administrator's own display name, when one was chosen. */
  name: string | null;
  collections: number | null;
  comments: number | null;
  reports: number | null;
  activity: { id: number; action: string; entity: string; createdAt: string }[] | null;
};

/** The name the database gives an account that chose none (migration 2). */
const DEFAULT_NAME = "Reader";

export async function loadDashboard(userId: string): Promise<DashboardData> {
  const supabase = await createSupabaseServerClient();
  const count = { count: "exact", head: true } as const;
  const [profile, collections, comments, reports, audit] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle(),
    supabase.from("collections").select("id", count),
    supabase.from("comments").select("id", count),
    supabase.from("comment_reports").select("comment_id", count),
    supabase
      .from("audit_log")
      .select("id, action, entity, created_at")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  const name = profile.data?.display_name.trim();
  return {
    name: name && name !== DEFAULT_NAME ? name : null,
    collections: collections.error ? null : (collections.count ?? 0),
    comments: comments.error ? null : (comments.count ?? 0),
    reports: reports.error ? null : (reports.count ?? 0),
    activity:
      audit.data?.map((entry) => ({
        id: entry.id,
        action: entry.action,
        entity: entry.entity,
        createdAt: entry.created_at,
      })) ?? null,
  };
}
