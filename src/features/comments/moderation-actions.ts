"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { cacheTags } from "@/lib/cache-tags";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * Comment moderation (Phase 5 C4, administrator with MFA only). Status changes are audited by
 * the database (`comment.moderated`), removals too (`comment.removed`, migration 13). Each
 * action expires only the commented work's engagement tag, so the public page follows at once.
 */

export type ModerationState = { error?: string; done?: string };

const SESSION_EXPIRED = "Your session has ended. Sign in again.";
const id = z.uuid();
const statusSchema = z.enum(["approved", "hidden", "spam"]);

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

async function admin() {
  try {
    await requireAdmin();
    return await createSupabaseServerClient();
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
}

const DONE: Record<z.infer<typeof statusSchema>, string> = {
  approved: "The comment is public.",
  hidden: "The comment is hidden.",
  spam: "The comment is marked as spam and hidden.",
};

/** Hide, mark as spam, or make public (restore a hidden or spam comment; publish a held one). */
export async function setCommentStatus(
  _: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  const supabase = await admin();
  if (!supabase) return { error: SESSION_EXPIRED };
  const input = z
    .object({ commentId: id, status: statusSchema })
    .safeParse({ commentId: field(formData, "commentId"), status: field(formData, "status") });
  if (!input.success) return { error: "The request could not be read." };
  const { data, error } = await supabase
    .from("comments")
    .update({ status: input.data.status })
    .eq("id", input.data.commentId)
    .select("work_id");
  if (error || data.length !== 1) return { error: "This comment no longer exists." };
  updateTag(cacheTags.engagement(data[0]!.work_id));
  refresh();
  return { done: DONE[input.data.status] };
}

/** Removes a comment permanently (its replies stay, as top-level comments). */
export async function removeComment(
  _: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  const supabase = await admin();
  if (!supabase) return { error: SESSION_EXPIRED };
  const commentId = id.safeParse(field(formData, "commentId"));
  if (!commentId.success) return { error: "The request could not be read." };
  const { data, error } = await supabase
    .from("comments")
    .delete()
    .eq("id", commentId.data)
    .select("work_id");
  if (error || data.length !== 1) return { error: "This comment no longer exists." };
  updateTag(cacheTags.engagement(data[0]!.work_id));
  refresh();
  return { done: "The comment is removed." };
}

/** Resolves a comment's reports without changing the comment. */
export async function dismissReports(
  _: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  const supabase = await admin();
  if (!supabase) return { error: SESSION_EXPIRED };
  const commentId = id.safeParse(field(formData, "commentId"));
  if (!commentId.success) return { error: "The request could not be read." };
  const { error } = await supabase
    .from("comment_reports")
    .delete()
    .eq("comment_id", commentId.data);
  if (error) return { error: "The reports could not be resolved." };
  refresh();
  return { done: "Reports resolved." };
}
