"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { SESSION_EXPIRED, studioClient } from "@/lib/auth/studio";
import { emailNote, mailSoon } from "@/lib/mail/soon";
import { recordSoon } from "@/lib/recovery/notes";
import { plainText } from "@/lib/text/plain";
import { CATEGORY_KEYS, type Priority, type Status } from "./categories";
import { MESSAGE_MAX } from "./limits";

/* Answering and sorting requests for help: the administrator with the second factor only. */
export type SupportState = { error?: string; done?: string };

const UNREADABLE = "The request could not be read.";

export async function answerRequest(
  _previous: SupportState,
  form: FormData,
): Promise<SupportState> {
  const supabase = await studioClient();
  if (!supabase) return { error: SESSION_EXPIRED };
  const input = z
    .object({
      id: z.uuid(),
      body: plainText(MESSAGE_MAX),
      status: z.enum(["review", "waiting", "resolved"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Write an answer first (up to 5,000 characters)." };
  const { id, body, status } = input.data;
  const { error } = await supabase.rpc("support_answer", {
    p_id: id,
    p_body: body,
    p_status: status,
  });
  if (error) {
    return {
      error:
        error.code === "P0002"
          ? "Nobody can receive this answer any more: the account has been deleted."
          : "The answer was not sent. Try again.",
    };
  }
  mailSoon();
  refresh();
  return { done: `Answered. The sender reads it on the site; ${emailNote()}.` };
}

export async function changeRequest(
  _previous: SupportState,
  form: FormData,
): Promise<SupportState> {
  const supabase = await studioClient();
  if (!supabase) return { error: SESSION_EXPIRED };
  const input = z
    .object({
      id: z.uuid(),
      status: z.enum(["submitted", "review", "waiting", "resolved", "closed"] satisfies Status[]),
      priority: z.enum(["urgent", "high", "normal", "low"] satisfies Priority[]),
      category: z.enum(CATEGORY_KEYS),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: UNREADABLE };
  const { id, status, priority, category } = input.data;
  const { error } = await supabase.rpc("support_change", {
    p_id: id,
    p_status: status,
    p_priority: priority,
    p_category: category,
  });
  if (error) return { error: "It was not changed. Try again." };
  mailSoon();
  refresh();
  return { done: "Saved." };
}

/** A request without news, after the administrator looked at it: it stays open, or it is closed. */
export async function reviewRequest(
  _previous: SupportState,
  form: FormData,
): Promise<SupportState> {
  const supabase = await studioClient();
  if (!supabase) return { error: SESSION_EXPIRED };
  const input = z
    .object({ id: z.uuid(), close: z.enum(["yes", "no"]) })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: UNREADABLE };
  const close = input.data.close === "yes";
  const { error } = await supabase.rpc("support_review", { p_id: input.data.id, p_close: close });
  if (error) {
    return {
      error:
        error.code === "PT409"
          ? "Something has changed meanwhile, perhaps a new message. Load the page again."
          : "It was not saved. Try again.",
    };
  }
  if (close) mailSoon();
  refresh();
  return {};
}

export async function deleteRequest(
  _previous: SupportState,
  form: FormData,
): Promise<SupportState> {
  const supabase = await studioClient();
  if (!supabase) return { error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: UNREADABLE };
  const { error } = await supabase.rpc("support_delete", { p_id: id.data });
  if (error) return { error: "It was not deleted. Load the page again." };
  recordSoon();
  redirect("/admin/support");
}
