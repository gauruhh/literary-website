import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * The administrator's view of a work's access (Phase 5 C7), through aal2-only functions: the
 * level, whether a key is set (never the key or its hash), pause state, grants and the latest
 * guessing alert.
 */
export type WorkAccess = {
  level: "public" | "protected";
  hasKey: boolean;
  keySetAt: string | null;
  paused: boolean;
  activeGrants: number;
  lastAlertAt: string | null;
  grants: { userId: string; name: string; grantedAt: string; current: boolean }[];
};

export async function getWorkAccess(workId: string): Promise<WorkAccess | null> {
  const supabase = await createSupabaseServerClient();
  const [state, grants] = await Promise.all([
    supabase.rpc("admin_work_access", { p_work_id: workId }),
    supabase.rpc("admin_work_access_grants", { p_work_id: workId }),
  ]);
  if (state.error || grants.error) {
    throw new Error(`Could not load the work's access (${(state.error ?? grants.error)?.code})`);
  }
  const row = state.data[0];
  if (!row) return null;
  return {
    level: row.access_level,
    hasKey: row.has_key,
    keySetAt: row.key_set_at ?? null,
    paused: row.unlock_paused,
    activeGrants: row.active_grants,
    lastAlertAt: row.last_alert_at ?? null,
    grants: grants.data.map((grant) => ({
      userId: grant.user_id,
      name: grant.display_name ?? "",
      grantedAt: grant.granted_at,
      current: grant.current,
    })),
  };
}
