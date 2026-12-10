import { z } from "zod";

/*
 * Inputs to the comment Server Actions (Phase 5 C4, FR-15). Shape only: the database enforces
 * the rest (post-moderation trigger, RLS, the limiter, links and repeats; migration 13).
 * Comments are plain text: NFC-normalised (the database refuses anything else), never
 * otherwise changed, and always rendered as text.
 */

export const COMMENT_MAX = 4000;

const body = z
  .string()
  .transform((value) => value.normalize("NFC"))
  .pipe(
    z
      .string()
      .max(COMMENT_MAX)
      .refine((value) => value.trim().length > 0),
  );

export const postCommentSchema = z.object({
  workId: z.uuid(),
  parentId: z.uuid().optional(),
  body,
  /** Honeypot (C5): people never see it. */
  website: z.literal("").optional(),
});

export const editCommentSchema = z.object({ workId: z.uuid(), commentId: z.uuid(), body });

export const deleteCommentSchema = z.object({ workId: z.uuid(), commentId: z.uuid() });

export const reportCommentSchema = z.object({
  workId: z.uuid(),
  commentId: z.uuid(),
  reason: z
    .string()
    .transform((value) => value.normalize("NFC").trim())
    .pipe(z.string().min(1).max(500)),
});

export type CommentError =
  "signIn" | "invalid" | "rateLimited" | "rejected" | "notAllowed" | "failed";

/** Maps a database error to what the reader is told (never the database's own text). */
export function commentError(code: string | undefined): CommentError {
  if (code === "PT429") return "rateLimited";
  if (code === "23514") return "rejected";
  if (code === "42501") return "notAllowed";
  if (code === "23505") return "rejected";
  return "failed";
}

/**
 * Readers write in either language, whatever the work's: a mostly Devanagari comment is
 * marked Nepali (for screen readers and the Devanagari face); others follow the page.
 */
export function commentLang(body: string): "ne" | undefined {
  const letters = body.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return undefined;
  const devanagari = letters.filter((letter) => /\p{Script=Devanagari}/u.test(letter)).length;
  return devanagari * 2 > letters.length ? "ne" : undefined;
}
