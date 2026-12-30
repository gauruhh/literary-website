import "server-only";
import { after } from "next/server";
import { z } from "zod";
import { readRecoveryCopyEnv } from "@/lib/env";
import { createSupabaseSiteClient } from "@/lib/supabase/site";
import { sealList } from "./seal";

/**
 * A copy of the list of deletions and choices, kept outside the database it describes (owner,
 * 2026-12-30, final corrections, section 4): if that database is destroyed, the newest copy says what
 * must not come back with an older backup. The regular job calls this every minute; only a changed
 * list is sent, or once a day. Thirty files, one a day, written over: nothing collects, and no copy is
 * older than 30 days while the job runs.
 *
 * It needs a private place outside this project (RECOVERY_COPY_URL, docs/runbooks/backup-restore.md,
 * section 5 E). Without it nothing is read or sent: "off".
 */
export type CopyResult = "off" | "unchanged" | "sent" | "failed";

const answer = z.object({
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  list: z.looseObject({ format: z.literal("gauruh-deletions"), made_at: z.string().min(1) }),
});

export async function sendListCopy(): Promise<CopyResult> {
  const env = readRecoveryCopyEnv();
  const site = env ? createSupabaseSiteClient() : null;
  if (!env || !site) return "off";
  const { data, error } = await site.rpc("recovery_copy");
  // Before migration 31 the function does not exist: nothing to copy yet.
  if (error) return error.code === "PGRST202" ? "off" : "failed";
  if (data === null) return "unchanged";
  const copy = answer.safeParse(data);
  if (!copy.success) return "failed";
  const { list, sha256 } = copy.data;
  const day = Math.floor(Date.parse(list.made_at) / 86_400_000) % 30;
  try {
    const response = await fetch(`${env.url}/list-${String(day).padStart(2, "0")}.json`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.token}`,
        apikey: env.token,
        "content-type": "application/json",
        // Supabase Storage: write over the file of thirty days ago.
        "x-upsert": "true",
      },
      body: JSON.stringify(sealList(list, env.key)),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return "failed";
  } catch {
    return "failed";
  }
  const noted = await site.rpc("recovery_copied", { p_sha256: sha256 });
  return noted.error ? "failed" : "sent";
}

/** Right after an account was deleted, once the answer is on its way; the regular job repeats it. */
export function copySoon() {
  if (!readRecoveryCopyEnv()) return;
  after(async () => {
    await sendListCopy().catch(() => null);
  });
}
