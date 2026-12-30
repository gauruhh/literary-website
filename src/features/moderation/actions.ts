"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { REPORT_KEYS } from "@/features/comments/reports";
import { APPEAL_MAX } from "@/features/decisions/limits";
import { SESSION_EXPIRED, studioClient } from "@/lib/auth/studio";
import { cacheTags } from "@/lib/cache-tags";
import { emailNote, mailSoon } from "@/lib/mail/soon";
import { recordSoon } from "@/lib/recovery/notes";
import { plainText } from "@/lib/text/plain";

/*
 * What the administrator decides about comments and accounts (owner, 2026-12-28), with the second
 * factor only. The database checks that again, records every action, and tells the reader in the
 * same transaction; here only the words of the outcome and the public page's cache.
 */
export type ModerationState = { error?: string; done?: string };
type Client = NonNullable<Awaited<ReturnType<typeof studioClient>>>;

const UNREADABLE = "The request could not be read.";
const PROBLEM: Record<string, string> = {
  P0002: "It no longer exists.",
  PT409:
    "Something has changed meanwhile: it is already over or already answered. Load the page again.",
  "42501": "This account cannot be restricted.",
  "22023": "Choose a lower level than the present one.",
};
const problem = (code: string) => PROBLEM[code] ?? "It did not work. Try again.";
const level = z.coerce.number().int().min(1).max(5);
const noteSchema = z.union([z.literal(""), plainText(1000)]).default("");

/** One action: the administrator, the form's values, one call, and what is said afterwards. */
async function act<T extends z.ZodType>(
  form: FormData,
  schema: T,
  run: (supabase: Client, input: z.output<T>) => PromiseLike<{ error: { code: string } | null }>,
  done: string,
  unreadable = UNREADABLE,
): Promise<ModerationState> {
  const supabase = await studioClient();
  if (!supabase) return { error: SESSION_EXPIRED };
  const input = schema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: unreadable };
  const { error } = await run(supabase, input.data);
  if (error) return { error: problem(error.code) };
  mailSoon();
  refresh();
  return { done };
}

const judgeSchema = z.object({
  commentId: z.uuid(),
  verdict: z.enum(["keep", "hide", "spam", "remove"]),
});
const JUDGED = {
  keep: "The comment is public. Its reports are closed.",
  hide: "The comment is hidden.",
  spam: "The comment is marked as spam and hidden.",
  remove: "The comment and its replies are removed.",
} as const;

export async function judgeComment(
  _previous: ModerationState,
  form: FormData,
): Promise<ModerationState> {
  const supabase = await studioClient();
  if (!supabase) return { error: SESSION_EXPIRED };
  const input = judgeSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: UNREADABLE };
  const { commentId, verdict } = input.data;
  const { data, error } = await supabase.rpc("moderate_comment", {
    p_comment_id: commentId,
    p_action: verdict,
  });
  let work: string | null = data;
  if (error?.code === "PGRST202") work = await judgeBefore(supabase, commentId, verdict);
  else if (error) return { error: problem(error.code) };
  if (!work) return { error: "This comment no longer exists." };
  updateTag(cacheTags.engagement(work));
  if (verdict === "remove") recordSoon();
  refresh();
  return { done: JUDGED[verdict] };
}

/** The same with the older database (migration 13), until the owner has applied migration 24. */
async function judgeBefore(
  supabase: Client,
  id: string,
  verdict: keyof typeof JUDGED,
): Promise<string | null> {
  const comments = () => supabase.from("comments");
  if (verdict === "remove") {
    if ((await comments().delete().eq("parent_id", id)).error) return null;
    const { data } = await comments().delete().eq("id", id).select("work_id").maybeSingle();
    return data?.work_id ?? null;
  }
  const status = ({ keep: "approved", hide: "hidden", spam: "spam" } as const)[verdict];
  const { data } = await comments().update({ status }).eq("id", id).select("work_id").maybeSingle();
  if (data && verdict === "keep") {
    await supabase.from("comment_reports").delete().eq("comment_id", id);
  }
  return data?.work_id ?? null;
}

export async function closeFlag(_previous: ModerationState, form: FormData) {
  return act(
    form,
    z.object({ id: z.uuid() }),
    (supabase, { id }) => supabase.rpc("close_flag", { p_id: id }),
    "Checked and closed.",
  );
}

export async function decideAccount(_previous: ModerationState, form: FormData) {
  return act(
    form,
    z.object({ user: z.uuid(), level, category: z.enum(REPORT_KEYS), reason: plainText(1000) }),
    (supabase, input) =>
      supabase.rpc("decide_account", {
        p_user_id: input.user,
        p_level: input.level,
        p_category: input.category,
        p_reason: input.reason,
      }),
    `Done. The reader finds it in their account; ${emailNote()}.`,
    "Choose what to do and what it is about, and write the reason.",
  );
}

export async function changeDecision(_previous: ModerationState, form: FormData) {
  return act(
    form,
    z.object({
      id: z.uuid(),
      how: z.enum(["reduce", "end", "reverse"]),
      level: level.optional(),
      note: noteSchema,
    }),
    (supabase, input) =>
      supabase.rpc("change_decision", {
        p_id: input.id,
        p_how: input.how,
        ...(input.how === "reduce" && input.level ? { p_level: input.level } : {}),
        ...(input.note ? { p_note: input.note } : {}),
      }),
    `Changed. The reader finds it in their account; ${emailNote()}.`,
  );
}

export async function answerAppeal(_previous: ModerationState, form: FormData) {
  return act(
    form,
    z.object({
      id: z.uuid(),
      outcome: z.enum(["upheld", "reduced", "overturned"]),
      level: level.optional(),
      answer: plainText(APPEAL_MAX),
    }),
    (supabase, input) =>
      supabase.rpc("answer_appeal", {
        p_id: input.id,
        p_outcome: input.outcome,
        p_answer: input.answer,
        ...(input.outcome === "reduced" && input.level ? { p_level: input.level } : {}),
      }),
    `Answered. The reader finds it in their account; ${emailNote()}.`,
    "Choose the outcome and write an answer for the reader.",
  );
}

/** A suspension that was wrong, after its account was deleted: the address may register again. */
export async function allowEmail(
  _previous: ModerationState,
  form: FormData,
): Promise<ModerationState> {
  const supabase = await studioClient();
  if (!supabase) return { error: SESSION_EXPIRED };
  const email = z
    .email()
    .max(320)
    .safeParse(String(form.get("email") ?? "").trim());
  if (!email.success) return { error: "Write the full email address." };
  const { data, error } = await supabase.rpc("allow_email", { p_email: email.data });
  if (error) return { error: problem(error.code) };
  refresh();
  return {
    done: data
      ? "This address can register again."
      : "This address was not kept back. It can register.",
  };
}

export async function reopenAppeal(_previous: ModerationState, form: FormData) {
  return act(
    form,
    z.object({ id: z.uuid(), note: noteSchema }),
    (supabase, { id, note }) =>
      supabase.rpc("reopen_appeal", { p_id: id, ...(note ? { p_note: note } : {}) }),
    `Open again. The reader finds it in their account; ${emailNote()}.`,
  );
}
