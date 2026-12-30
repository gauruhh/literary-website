import "server-only";
import { after } from "next/server";
import { z } from "zod";
import { readRecoveryCopyEnv } from "@/lib/env";
import { createSupabaseSiteClient } from "@/lib/supabase/site";
import { store } from "./place";
import { isWholeNote, noteName, sealNote, type Note } from "./seal";

/**
 * RECOVER-03 (owner, 2026-12-31): what a reader has deleted is known outside the database before the
 * reader is told that it is certain. The deletion itself is done first and never waits for this, is never refused
 * and never undone by it: only the words of the answer depend on it.
 *
 * - "recorded": every deletion of this database is known to have arrived outside, this one too.
 * - "late": not known yet. The regular job tries again every minute, and the reader is told so.
 * - "off": no place outside is set up, or the database does not know notes yet (migration 33).
 */
export type Recorded = "recorded" | "late" | "off";

/** How long a reader waits at most. */
const PATIENCE = 2_000;

const answer = z.object({ note: z.custom<Note>(isWholeNote), more: z.boolean() });

/** One note about everything that is still open. The regular job calls it as well. */
export async function sendNote(milliseconds = 10_000): Promise<Recorded> {
  const env = readRecoveryCopyEnv();
  const site = env ? createSupabaseSiteClient() : null;
  if (!env || !site) return "off";
  const { data, error } = await site.rpc("recovery_note");
  if (error) return error.code === "PGRST202" ? "off" : "late";
  if (data === null) return "recorded";
  const said = answer.safeParse(data);
  if (!said.success) return "late";
  const { note, more } = said.data;
  const sealed = JSON.stringify(sealNote(note, env.key));
  if (!(await store(env, noteName(note.histories, note.seq), sealed, milliseconds))) return "late";
  // It has arrived; if this answer is lost, the same is sent once more, which does no harm.
  await site.rpc("recovery_noted", { p_numbers: note.records.map(([number]) => number) });
  return more ? "late" : "recorded";
}

/** After a deletion of a reader's: waits a moment for the note, and lets it finish in any case. */
export async function recordDeletion(): Promise<Recorded> {
  if (!readRecoveryCopyEnv()) return "off";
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
  if (!readRecoveryCopyEnv()) return;
  after(async () => {
    await sendNote().catch(() => null);
  });
}
