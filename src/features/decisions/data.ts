import "server-only";
import type { Reader } from "@/features/reader-auth/account-data";
import { isLevel, type Appeal, type Decision } from "./decision";

/** The reader's own decisions (RLS: nobody else's), the newest first; none before migration 24. */
export async function myDecisions(supabase: Reader["supabase"], id?: string) {
  let query = supabase
    .from("account_decisions")
    .select("id, level, reason, made_at, ends_at, over_at, over_how")
    .order("made_at", { ascending: false })
    .limit(50);
  if (id) query = query.eq("id", id);
  const { data } = await query;
  return (data ?? []).flatMap((row): Decision[] =>
    isLevel(row.level)
      ? [
          {
            id: row.id,
            level: row.level,
            reason: row.reason,
            madeAt: row.made_at,
            endsAt: row.ends_at,
            overAt: row.over_at,
            overHow: row.over_how,
          },
        ]
      : [],
  );
}

/** The appeals against them, by decision. */
export async function myAppeals(supabase: Reader["supabase"], id?: string) {
  let query = supabase
    .from("appeals")
    .select("decision_id, body, created_at, outcome, answer, reopened_at");
  if (id) query = query.eq("decision_id", id);
  const { data } = await query;
  return new Map(
    (data ?? []).map((row): [string, Appeal] => [
      row.decision_id,
      {
        body: row.body,
        createdAt: row.created_at,
        outcome: row.outcome,
        answer: row.answer,
        reopened: row.reopened_at !== null,
      },
    ]),
  );
}
