"use server";

import { updateTag } from "next/cache";
import { cacheTags } from "@/lib/cache-tags";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { recordDeletion } from "@/lib/recovery/notes";
import { refusal, type Refusal } from "@/lib/supabase/refused";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ReactionCounts, ReactionKind } from "./kinds";
import { readCounts } from "./queries";
import { reactionKindSchema, setReactionSchema, workIdSchema } from "./schema";

/*
 * Reactions (Phase 5 C3, FR-14; one reaction per reader and work, owner 2026-12-27). Each call
 * runs with the reader's own session and the publishable key: RLS allows only the caller's own
 * rows on readable works, and the database limiter (migration 13) applies to every insert. No
 * service-role key.
 *
 * One reaction: migration 19 makes the database itself replace the earlier one. Until it is
 * applied (and for a reader who gave several before the rule) `setReaction` removes the older
 * ones it finds after its own insert. The newest always wins, so parallel requests end with one.
 */

/** `kinds`: the reader's own, newest first (several only from before the rule). */
export type ReactionState = {
  signedIn: boolean;
  kinds: ReactionKind[];
  /** The work's totals read together with them; null when they could not be read. */
  counts: ReactionCounts | null;
};
export type ReactionResult =
  /** late: taken back, but not yet known to be in the recovery system (RECOVER-03). */
  | { ok: true; kinds: ReactionKind[]; counts: ReactionCounts | null; late?: true }
  | { ok: false; error: "signIn" | "rateLimited" | "failed" | Refusal };

async function signedInReader() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const viewer = data ? viewerFromClaims(data.claims) : null;
  return viewer ? { supabase, userId: viewer.userId } : null;
}
type Session = NonNullable<Awaited<ReturnType<typeof signedInReader>>>;

/** The reader's own reactions to a work, newest first; null when they cannot be read. */
async function ownKinds({ supabase, userId }: Session, workId: string) {
  const { data, error } = await supabase
    .from("reactions")
    .select("kind")
    .eq("work_id", workId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("kind");
  if (error) return null;
  return data
    .map((row) => reactionKindSchema.safeParse(row.kind))
    .flatMap((kind) => (kind.success ? [kind.data] : []));
}

const totals = ({ supabase }: Session, workId: string) =>
  readCounts(supabase, workId).catch(() => null);

/** The signed-in reader's own reaction and the totals (asked for by the client island). */
export async function reactionState(workId: unknown): Promise<ReactionState> {
  const none: ReactionState = { signedIn: false, kinds: [], counts: null };
  const id = workIdSchema.safeParse(workId);
  if (!id.success || !hasSupabaseEnv()) return none;
  const session = await signedInReader();
  if (!session) return none;
  const [kinds, counts] = await Promise.all([ownKinds(session, id.data), totals(session, id.data)]);
  return { signedIn: true, kinds: kinds ?? [], counts };
}

/** Makes `kind` the reader's one reaction to the work, or takes it back (null). */
export async function setReaction(input: unknown): Promise<ReactionResult> {
  const parsed = setReactionSchema.safeParse(input);
  if (!parsed.success || !hasSupabaseEnv()) return { ok: false, error: "failed" };
  const session = await signedInReader();
  if (!session) return { ok: false, error: "signIn" };
  const { workId, kind } = parsed.data;
  const own = () =>
    session.supabase.from("reactions").delete().eq("work_id", workId).eq("user_id", session.userId);

  let kinds: ReactionKind[] = [];
  let late = false;
  if (kind === null) {
    const { error } = await own();
    if (error) return { ok: false, error: "failed" };
    // Another one instead of it (below) deletes nothing in the reader's eyes: the regular job notes that.
    late = (await recordDeletion()) === "late";
  } else {
    // The new one first: if it is refused, the reader's earlier reaction is still there.
    const { error } = await session.supabase.from("reactions").insert({ work_id: workId, kind });
    // 23505: it is already there (a second tab, a repeated request): the wish holds.
    if (error && error.code !== "23505") {
      return {
        ok: false,
        error: refusal(error.code) ?? (error.code === "PT429" ? "rateLimited" : "failed"),
      };
    }
    updateTag(cacheTags.engagement(workId));
    const found = await ownKinds(session, workId);
    if (!found) return { ok: false, error: "failed" };
    const keep = error && found.includes(kind) ? kind : found[0];
    const older = found.filter((other) => other !== keep);
    // Only the ones seen here: a choice made meanwhile elsewhere is never removed unseen.
    if (older.length > 0 && (await own().in("kind", older)).error) {
      return { ok: false, error: "failed" };
    }
    kinds = keep ? [keep] : [];
  }
  updateTag(cacheTags.engagement(workId));
  const counts = await totals(session, workId);
  return { ok: true, kinds, counts, ...(late ? { late } : {}) };
}
