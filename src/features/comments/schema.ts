import { z } from "zod";
import { refusal } from "@/lib/supabase/refused";
import { NEVER_SERIOUS, REPORT_KEYS, REPORT_MAX } from "./reports";
import { COMMENT_MAX, type CommentError } from "./text";

/*
 * Inputs to the comment Server Actions (Phase 5 C4, FR-15). Shape only: the database enforces
 * the rest (post-moderation trigger, RLS, the limiter, links and repeats; migration 13).
 * Comments are plain text: NFC-normalised (the database refuses anything else), never
 * otherwise changed, and always rendered as text.
 */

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

/** A category always; words only where the category alone says nothing (migration 24). */
export const reportCommentSchema = z
  .object({
    workId: z.uuid(),
    commentId: z.uuid(),
    category: z.enum(REPORT_KEYS),
    serious: z.boolean().default(false),
    reason: z
      .string()
      .default("")
      .transform((value) => value.normalize("NFC").trim())
      .pipe(z.string().max(REPORT_MAX)),
  })
  .refine(({ category, reason }) => category !== "other" || reason !== "", { path: ["reason"] })
  .transform((report) => ({
    ...report,
    serious: report.serious && !NEVER_SERIOUS.includes(report.category),
  }));

/** Maps a database error to what the reader is told (never the database's own text). */
export function commentError(code: string | undefined): CommentError {
  const refused = refusal(code);
  if (refused) return refused;
  if (code === "PT429") return "rateLimited";
  if (code === "23514") return "rejected";
  if (code === "42501") return "notAllowed";
  if (code === "23505") return "rejected";
  return "failed";
}
