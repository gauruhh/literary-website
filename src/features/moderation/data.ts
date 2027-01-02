import "server-only";
import { cache } from "react";
import { z } from "zod";
import { REPORT_KEYS } from "@/features/comments/reports";
import { isLevel, type Level } from "@/features/decisions/decision";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * What the Studio's Moderation pages read (migration 24). Every function asks for the
 * administrator with the second factor again; before the migration is applied each answers null.
 */
const category = z.enum(REPORT_KEYS);
const level = z.number().refine((value): value is Level => isLevel(value));

const commentCase = z.object({
  id: z.uuid(),
  user: z.uuid(),
  author: z.string(),
  body: z.string(),
  status: z.enum(["pending", "approved", "hidden", "spam"]),
  review: z.string().nullable(),
  created: z.string(),
  edited: z.string().nullable(),
  reply: z.boolean(),
  replies: z.number(),
  work: z.string().nullable(),
  slug: z.string(),
  reports: z.array(
    z.object({
      category,
      serious: z.boolean(),
      reason: z.string().nullable(),
      at: z.string(),
      by: z.string(),
      by_id: z.uuid(),
      /** What the comment said when it was reported, if it has been changed since. */
      words: z.string().nullable(),
    }),
  ),
});
export type CommentCase = z.infer<typeof commentCase>;

const decisionCase = z.object({
  id: z.uuid(),
  user: z.uuid(),
  reader: z.string(),
  level,
  category,
  reason: z.string(),
  made: z.string(),
  ends: z.string().nullable(),
  over: z.string().nullable(),
  how: z.string().nullable(),
  running: z.boolean(),
  appeal: z
    .object({
      body: z.string(),
      at: z.string(),
      outcome: z.string().nullable(),
      answer: z.string().nullable(),
      answered: z.string().nullable(),
      reopened: z.string().nullable(),
    })
    .nullable(),
  events: z.array(
    z.object({
      at: z.string(),
      what: z.string(),
      level: z.number().nullable(),
      note: z.string().nullable(),
    }),
  ),
});
export type DecisionCase = z.infer<typeof decisionCase>;

const flag = z.object({
  id: z.uuid(),
  user: z.uuid(),
  reader: z.string(),
  kind: z.string(),
  times: z.number(),
  at: z.string(),
  last: z.string(),
  comment: commentCase.nullable(),
});
export type Flag = z.infer<typeof flag>;

const evidence = z.object({
  id: z.uuid(),
  user: z.uuid().optional(),
  reader: z.string().optional(),
  work: z.string().nullish(),
  body: z.string(),
  written: z.string(),
  what: z.string(),
  at: z.string(),
  reports: z.array(
    z.object({ category, serious: z.boolean(), at: z.string(), words: z.string().nullable() }),
  ),
});
export type Evidence = z.infer<typeof evidence>;

const archived = z.object({
  category,
  level,
  how: z.string(),
  appeal: z.string().nullable(),
  month: z.string(),
  expires: z.string(),
});

const PARTS = {
  reports: commentCase,
  flags: flag,
  restrictions: decisionCase,
  appeals: decisionCase,
  history: decisionCase,
  evidence,
  archive: archived,
};
export type Part = keyof typeof PARTS;
const PAGE = 30;

export type Listed<P extends Part> = { items: z.infer<(typeof PARTS)[P]>[]; more: boolean };

/** One page of a list, counted from 0; null: the database does not have it yet. */
export async function listCases<P extends Part>(part: P, page = 0): Promise<Listed<P> | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("moderation_list", { p_part: part, p_page: page });
  if (error?.code === "PGRST202") return null;
  if (error) throw new Error(`Could not load the cases (${error.code})`);
  const items = z.array(PARTS[part]).parse(data) as Listed<P>["items"];
  return { items: items.slice(0, PAGE), more: items.length > PAGE };
}

const readerCase = z.object({
  id: z.uuid(),
  name: z.string(),
  joined: z.string(),
  admin: z.boolean(),
  decisions: z.array(decisionCase),
  comments: z.array(commentCase),
  evidence: z.array(evidence),
});

/** Whether addresses of deleted, permanently suspended accounts are kept back; null: not yet. */
export async function barredState() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("barred_state").maybeSingle();
  return error ? null : data;
}

/** One reader for deciding about them; never their email address. */
export async function readerForReview(id: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("moderation_reader", { p_user_id: id });
  if (error) {
    if (error.code === "PGRST202") return null;
    throw new Error(`Could not load the reader (${error.code})`);
  }
  return data ? readerCase.parse(data) : null;
}

/** What waits in Moderation and Support, for the numbers in the navigation; null: not known. */
export const waiting = cache(async () => {
  const supabase = await createSupabaseServerClient();
  const [moderation, support] = await Promise.all([
    supabase.rpc("moderation_counts").maybeSingle(),
    supabase.rpc("support_counts").maybeSingle(),
  ]);
  return {
    moderation: moderation.error ? null : moderation.data,
    support: support.error ? null : support.data,
  };
});
