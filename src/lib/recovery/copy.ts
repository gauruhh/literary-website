import "server-only";
import { after } from "next/server";
import { z } from "zod";
import { readRecoveryCopyEnv } from "@/lib/env";
import { createSupabaseSiteClient } from "@/lib/supabase/site";
import { copyName, isWholeList, sealList, type WholeList } from "./seal";

/**
 * A copy of the list of deletions and choices, kept outside the database it describes (owner,
 * 2026-12-30, final corrections, section 4): if that database is destroyed, the newest copy says what
 * must not come back with an older backup. The regular job calls this every minute; only a changed
 * list is sent, or once a day.
 *
 * Each copy is a new file and none is ever written over or deleted from here, so two that are on
 * their way at the same time cannot replace each other, and the token needs no right but to add
 * files. The place itself deletes them after 30 days: that rule is part of setting it up.
 *
 * It needs a private place outside this project (RECOVERY_COPY_URL, docs/runbooks/backup-restore.md,
 * section 5 E). Without it nothing is read or sent: "off".
 */
export type CopyResult = "off" | "unchanged" | "sent" | "failed";

const answer = z
  .object({
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    seq: z.number().int().positive(),
    // Not only the head of it: a list without one of its parts is not sent and never noted as arrived.
    list: z.custom<WholeList>(isWholeList),
  })
  .refine((copy) => copy.seq === copy.list.seq);

/** Where the place has stored a file, in its own words: bucket, folders and name (Supabase Storage: Key). */
const storedAs = (url: string, name: string) =>
  `${decodeURIComponent(/\/object\/(.+)$/.exec(new URL(url).pathname)?.[1] ?? "")}/${name}`;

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
  const { list, sha256, seq } = copy.data;
  const name = copyName(list.histories, seq);
  try {
    const response = await fetch(`${env.url}/${name}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.token}`,
        apikey: env.token,
        "content-type": "application/json",
        // Never over an existing file: Supabase Storage, and whoever knows the usual header.
        "x-upsert": "false",
        "if-none-match": "*",
      },
      body: JSON.stringify(sealList(list, env.key)),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return "failed";
    // "Yes" is not enough: the place has to name the very file it has stored, with bucket and folders.
    const stored = z.object({ Key: z.string() }).safeParse(await response.json());
    if (!stored.success || stored.data.Key !== storedAs(env.url, name)) return "failed";
  } catch {
    return "failed";
  }
  // This number has arrived. The database keeps the highest, whichever answer comes last.
  const noted = await site.rpc("recovery_copied", { p_seq: seq, p_sha256: sha256 });
  return noted.error ? "failed" : "sent";
}

/** Right after an account was deleted, once the answer is on its way; the regular job repeats it. */
export function copySoon() {
  if (!readRecoveryCopyEnv()) return;
  after(async () => {
    await sendListCopy().catch(() => null);
  });
}
