"use server";

import { hasSupabaseEnv } from "@/lib/env";
import { viewerFromClaims } from "@/lib/auth/claims";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { initialOf } from "@/features/reader-auth/initial";
import type { ReactionCounts, ReactionKind } from "./kinds";
import { readCounts } from "./queries";
import { listReactionsSchema, PEOPLE_PER_PAGE, reactionKindSchema } from "./schema";

/*
 * Who reacted (owner, 2026-12-27): asked for only when a signed-in reader opens the list. The
 * database decides (migration 20): signed in, may read the work, and only reactions given since
 * names are shown. Nothing here is cached, and nothing but the name, whether there is a picture
 * and the reaction leaves the server; `ref` is the reaction's own number, never the account's.
 */
export type ReactionPerson = {
  ref: string;
  name: string;
  initial: string | null;
  picture: boolean;
  kind: ReactionKind;
};
/** "unavailable": the database does not have the list yet (migration 20 is not applied). */
export type PeopleError = "signIn" | "unavailable" | "failed";
export type PeopleResult =
  | { ok: true; people: ReactionPerson[]; more: boolean; counts: ReactionCounts | null }
  | { ok: false; error: PeopleError };

export async function listReactions(input: unknown): Promise<PeopleResult> {
  const parsed = listReactionsSchema.safeParse(input);
  if (!parsed.success || !hasSupabaseEnv()) return { ok: false, error: "failed" };
  const { workId, kind, after } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims || !viewerFromClaims(claims.claims)) return { ok: false, error: "signIn" };
  const [list, counts] = await Promise.all([
    supabase.rpc("work_reactions", {
      p_work_id: workId,
      ...(kind ? { p_kind: kind } : {}),
      ...(after.length > 0 ? { p_after: after } : {}),
    }),
    readCounts(supabase, workId).catch(() => null),
  ]);
  // PGRST202: there is no such function.
  if (list.error) {
    return { ok: false, error: list.error.code === "PGRST202" ? "unavailable" : "failed" };
  }
  const people = list.data.flatMap((row): ReactionPerson[] => {
    const known = reactionKindSchema.safeParse(row.kind);
    if (!known.success) return [];
    return [
      {
        ref: row.ref,
        name: row.display_name,
        initial: initialOf(row.display_name),
        picture: row.has_picture,
        kind: known.data,
      },
    ];
  });
  return {
    ok: true,
    people: people.slice(0, PEOPLE_PER_PAGE),
    more: list.data.length > PEOPLE_PER_PAGE,
    counts,
  };
}
