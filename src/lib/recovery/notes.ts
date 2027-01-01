import "server-only";
import { after } from "next/server";
import { z } from "zod";
import { isRecoveryExpected, readRecoveryCopyEnv } from "@/lib/env";
import { createSupabaseSiteClient } from "@/lib/supabase/site";
import { store } from "./place";
import { isWholeNote, noteName, sealNote, type Note } from "./seal";

/**
 * RECOVER-03 (owner, 2026-12-31): what a reader has deleted is known outside the database before the
 * reader is told that it is certain. The deletion itself is done first and never waits for this, is never refused
 * and never undone by it: only the words of the answer depend on it.
 *
 * - "recorded": every deletion of this database is known to have arrived outside, this one too.
 * - "late": not known yet, for whatever reason: also when a setting or the database's function is missing. The
 *   regular job tries again every minute, and the reader is told so.
 * - "off": no place outside is meant to be used (isRecoveryExpected).
 */
export type Recorded = "recorded" | "late" | "off";

/** How long a reader waits at most. */
const PATIENCE = 2_000;

const answer = z.object({ note: z.custom<Note>(isWholeNote), more: z.boolean() });

/** For the server's log, as in copy.ts: the step and a code. */
function trouble(step: string, error?: { code?: string }): "late" {
  console.error(`[recovery] note: ${step} ${error?.code ?? "no code"}`);
  return "late";
}

/** One note about everything that is still open. The regular job calls it as well. */
export async function sendNote(milliseconds = 10_000): Promise<Recorded> {
  const env = readRecoveryCopyEnv();
  const site = env ? createSupabaseSiteClient() : null;
  if (!env || !site) return isRecoveryExpected() ? "late" : "off";
  const { data, error } = await site.rpc("recovery_note");
  if (error) return trouble("recovery_note", error);
  if (data === null) return "recorded";
  const said = answer.safeParse(data);
  if (!said.success) return trouble("recovery_note", { code: "not a whole note" });
  const { note, more } = said.data;
  const sealed = JSON.stringify(sealNote(note, env.key));
  if (!(await store(env, noteName(note.histories, note.seq), sealed, milliseconds)))
    return trouble("store");
  // It has arrived; if this answer is lost, the same is sent once more, which does no harm.
  await site.rpc("recovery_noted", {
    p_database: note.histories.at(-1)!,
    p_numbers: note.records.map(([number]) => number),
  });
  return more ? "late" : "recorded";
}

/** After a deletion of a reader's: waits a moment for the note, and lets it finish in any case. */
export async function recordDeletion(): Promise<Recorded> {
  if (!isRecoveryExpected()) return "off";
  const sending = sendNote().catch((): Recorded => "late");
  after(() => sending);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const enough = new Promise<Recorded>((done) => {
    timer = setTimeout(() => done("late"), PATIENCE);
  });
  return Promise.race([sending, enough]).finally(() => clearTimeout(timer));
}

/** The same once the answer is on its way, for what nobody waits for. */
export function recordSoon() {
  if (!isRecoveryExpected()) return;
  after(async () => {
    await sendNote().catch(() => null);
  });
}
