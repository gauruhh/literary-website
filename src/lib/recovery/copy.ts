import "server-only";
import { z } from "zod";
import { isRecoveryExpected, readRecoveryCopyEnv } from "@/lib/env";
import { createSupabaseSiteClient } from "@/lib/supabase/site";
import { store } from "./place";
import { copyName, isWholeList, sealList, type WholeList } from "./seal";

/**
 * A copy of the list of deletions and choices, kept outside the database it describes (owner,
 * 2026-12-30, final corrections, section 4): if that database is destroyed, the newest copy says what
 * must not come back with an older backup. The regular job calls this every minute; only a changed
 * list is sent, or once a day. What a reader deletes in between is in a note (notes.ts).
 *
 * Each copy is a new file and none is ever written over or deleted from here, so two that are on
 * their way at the same time cannot replace each other, and the key needs no right but to add
 * files. The place itself deletes them within 30 days: that rule is part of setting it up.
 *
 * It needs a private place outside this project (place.ts; docs/runbooks/backup-restore.md, section
 * 5 E). Where none is meant to be used nothing is read or sent: "off". A missing setting or function is
 * "failed".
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

export async function sendListCopy(): Promise<CopyResult> {
  const env = readRecoveryCopyEnv();
  const site = env ? createSupabaseSiteClient() : null;
  if (!env || !site) return isRecoveryExpected() ? "failed" : "off";
  const { data, error } = await site.rpc("recovery_copy");
  if (error) return "failed";
  if (data === null) return "unchanged";
  const copy = answer.safeParse(data);
  if (!copy.success) return "failed";
  const { list, sha256, seq } = copy.data;
  const sealed = JSON.stringify(sealList(list, env.key));
  if (!(await store(env, copyName(list.histories, seq), sealed, 10_000))) return "failed";
  // This number has arrived. The database keeps the highest, whichever answer comes last.
  const noted = await site.rpc("recovery_copied", { p_seq: seq, p_sha256: sha256 });
  return noted.error ? "failed" : "sent";
}
