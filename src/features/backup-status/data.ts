import "server-only";
import { z } from "zod";
import { readRecoveryCopyEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { BackupState } from "./state";

const schema = z.object({
  automatic: z.string().nullable(),
  copies: z.array(z.object({ id: z.uuid(), made: z.string() })),
  jobs: z.string().nullable(),
  deleting: z.boolean(),
  // Since migration 31.
  list: z.string().nullable().default(null),
  // Since migration 33.
  checked: z.string().nullable().optional(),
  waiting: z.string().nullable().default(null),
});

/** "missing": the database does not have it yet (migration 29); null: it could not be read. */
export async function readBackupState(): Promise<BackupState | "missing" | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("backup_state");
  if (error) return error.code === "PGRST202" ? "missing" : null;
  const state = schema.safeParse(data).data;
  return state ? { ...state, copying: readRecoveryCopyEnv() !== null } : null;
}
