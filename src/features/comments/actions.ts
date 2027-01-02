"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { cacheTags } from "@/lib/cache-tags";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { mailSoon } from "@/lib/mail/soon";
import { recordDeletion } from "@/lib/recovery/notes";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { initialOf } from "@/features/reader-auth/initial";
import type { CommentError } from "./text";
import {
  commentError,
  deleteCommentSchema,
  editCommentSchema,
  postCommentSchema,
  reportCommentSchema,
} from "./schema";

/*
 * Reader comment actions (Phase 5 C4, FR-15; post-moderation, ADR-018 revised). Each call runs
 * with the reader's own session and the publishable key; the database decides everything that
 * matters (who may write, status, limits, links, repeats), so a direct API request gets exactly
 * the same answers. No service-role key. Success expires only the work's engagement tag.
 */

export type MyComments = {
  signedIn: boolean;
  own: string[];
  reported: string[];
  /** Beside the reader's own writing field: the letter of their name, and whether to ask for a picture. */
  me: { initial: string | null; hasPicture: boolean };
};
/** late: deleted, but not yet known to be in the recovery system (RECOVER-03). */
export type CommentResult =
  { ok: true; id?: string; late?: true } | { ok: false; error: CommentError };

async function signedInReader() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const viewer = data ? viewerFromClaims(data.claims) : null;
  return viewer ? { supabase, viewer } : null;
}

/** Which of a work's comments are the reader's own or reported by them, and their picture. */
export async function myComments(workId: unknown): Promise<MyComments> {
  const none: MyComments = {
    signedIn: false,
    own: [],
    reported: [],
    me: { initial: null, hasPicture: false },
  };
  if (!z.uuid().safeParse(workId).success || !hasSupabaseEnv()) return none;
  const session = await signedInReader();
  if (!session) return none;
  const [own, reported, profile] = await Promise.all([
    session.supabase
      .from("comments")
      .select("id")
      .eq("work_id", workId as string)
      .eq("user_id", session.viewer.userId)
      .eq("status", "approved"),
    session.supabase
      .from("comment_reports")
      .select("comment_id, comments!inner(work_id)")
      .eq("reporter_id", session.viewer.userId)
      .eq("comments.work_id", workId as string),
    session.supabase
      .from("profiles")
      .select("display_name, avatar_path")
      .eq("id", session.viewer.userId)
      .maybeSingle(),
  ]);
  return {
    signedIn: true,
    own: own.data?.map((row) => row.id) ?? [],
    reported: reported.data?.map((row) => row.comment_id) ?? [],
    me: {
      initial: initialOf(profile.data?.display_name),
      hasPicture: Boolean(profile.data?.avatar_path),
    },
  };
}

export async function postComment(input: unknown): Promise<CommentResult> {
  const parsed = postCommentSchema.safeParse(input);
  if (!parsed.success) {
    // A filled honeypot is answered like success, so a script learns nothing (C5).
    const honeypot = parsed.error.issues.some((issue) => issue.path[0] === "website");
    return honeypot ? { ok: true } : { ok: false, error: "invalid" };
  }
  if (!hasSupabaseEnv()) return { ok: false, error: "failed" };
  const session = await signedInReader();
  if (!session) return { ok: false, error: "signIn" };
  const { workId, parentId, body } = parsed.data;
  const { data, error } = await session.supabase
    .from("comments")
    .insert({ work_id: workId, parent_id: parentId ?? null, body })
    .select("id, status")
    .single();
  if (error) {
    // It left no row; the attempt still counts for the flags about many or repeated comments.
    if (["PT429", "23514", "23505"].includes(error.code)) {
      await session.supabase.rpc("refused_comment", { p_body: body });
    }
    return { ok: false, error: commentError(error.code) };
  }
  updateTag(cacheTags.engagement(workId));
  mailSoon();
  // Before migration 13 a comment would be held: say so rather than pretend it is public.
  if (data.status !== "approved") return { ok: false, error: "failed" };
  return { ok: true, id: data.id };
}

export async function editComment(input: unknown): Promise<CommentResult> {
  const parsed = editCommentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  if (!hasSupabaseEnv()) return { ok: false, error: "failed" };
  const session = await signedInReader();
  if (!session) return { ok: false, error: "signIn" };
  const { workId, commentId, body } = parsed.data;
  const { data, error } = await session.supabase
    .from("comments")
    .update({ body })
    .eq("id", commentId)
    .eq("user_id", session.viewer.userId)
    .select("id");
  if (error) return { ok: false, error: commentError(error.code) };
  // No row: not the reader's own public comment (RLS), e.g. hidden meanwhile.
  if (data.length !== 1) return { ok: false, error: "notAllowed" };
  updateTag(cacheTags.engagement(workId));
  return { ok: true };
}

export async function deleteComment(input: unknown): Promise<CommentResult> {
  const parsed = deleteCommentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  if (!hasSupabaseEnv()) return { ok: false, error: "failed" };
  const session = await signedInReader();
  if (!session) return { ok: false, error: "signIn" };
  const { workId, commentId } = parsed.data;
  const { data, error } = await session.supabase
    .from("comments")
    .delete()
    .eq("id", commentId)
    .eq("user_id", session.viewer.userId)
    .select("id");
  if (error) return { ok: false, error: commentError(error.code) };
  if (data.length !== 1) return { ok: false, error: "notAllowed" };
  updateTag(cacheTags.engagement(workId));
  // It is deleted. What follows only decides what may truthfully be said about the recovery system.
  return (await recordDeletion()) === "late" ? { ok: true, late: true } : { ok: true };
}

export async function reportComment(input: unknown): Promise<CommentResult> {
  const parsed = reportCommentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  if (!hasSupabaseEnv()) return { ok: false, error: "failed" };
  const session = await signedInReader();
  if (!session) return { ok: false, error: "signIn" };
  const { workId, commentId, category, serious, reason } = parsed.data;
  const reports = session.supabase.from("comment_reports");
  let { error } = await reports.insert({
    comment_id: commentId,
    category,
    serious,
    reason: reason || null,
  });
  // Before migration 24 a report has words only.
  if (error?.code === "PGRST204") {
    ({ error } = await reports.insert({ comment_id: commentId, reason: reason || category }));
  }
  // 23505: already reported by this reader: the wish holds.
  if (error && error.code !== "23505") return { ok: false, error: commentError(error.code) };
  // A serious report may have hidden the comment for now.
  if (serious) updateTag(cacheTags.engagement(workId));
  mailSoon();
  return { ok: true };
}
