"use server";

import { updateTag } from "next/cache";
import { cacheTags } from "@/lib/cache-tags";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  reactionKindSchema,
  toggleReactionSchema,
  workIdSchema,
  type ReactionKind,
} from "./schema";

/*
 * Reactions (Phase 5 C3, FR-14). Each call runs with the reader's own session and the
 * publishable key: RLS allows only the caller's own rows on published works, and the database
 * limiter (migration 13) applies to every insert. No service-role key.
 */

export type MyReactions = { signedIn: boolean; kinds: ReactionKind[] };
export type ToggleResult = { ok: true } | { ok: false; error: "signIn" | "rateLimited" | "failed" };

async function signedInReader() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const viewer = data ? viewerFromClaims(data.claims) : null;
  return viewer ? { supabase, viewer } : null;
}

/** The signed-in reader's own reactions to a work (asked for by the client island). */
export async function myReactions(workId: unknown): Promise<MyReactions> {
  const id = workIdSchema.safeParse(workId);
  if (!id.success || !hasSupabaseEnv()) return { signedIn: false, kinds: [] };
  const session = await signedInReader();
  if (!session) return { signedIn: false, kinds: [] };
  const { data, error } = await session.supabase
    .from("reactions")
    .select("kind")
    .eq("work_id", id.data)
    .eq("user_id", session.viewer.userId);
  if (error) return { signedIn: true, kinds: [] };
  const kinds = data
    .map((row) => reactionKindSchema.safeParse(row.kind))
    .flatMap((kind) => (kind.success ? [kind.data] : []));
  return { signedIn: true, kinds };
}

/** Adds (`on`) or removes one of the reader's reactions; repeating either is harmless. */
export async function toggleReaction(input: unknown): Promise<ToggleResult> {
  const parsed = toggleReactionSchema.safeParse(input);
  if (!parsed.success || !hasSupabaseEnv()) return { ok: false, error: "failed" };
  const session = await signedInReader();
  if (!session) return { ok: false, error: "signIn" };
  const { workId, kind, on } = parsed.data;

  const { error } = on
    ? await session.supabase.from("reactions").insert({ work_id: workId, kind })
    : await session.supabase
        .from("reactions")
        .delete()
        .eq("work_id", workId)
        .eq("user_id", session.viewer.userId)
        .eq("kind", kind);
  // 23505: the reaction is already there (a second tab, a double click): the wish holds.
  if (error && error.code !== "23505") {
    return { ok: false, error: error.code === "PT429" ? "rateLimited" : "failed" };
  }
  updateTag(cacheTags.engagement(workId));
  return { ok: true };
}
