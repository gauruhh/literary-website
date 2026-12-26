import { z } from "zod";
import { REACTION_KINDS } from "./kinds";

/** Inputs to the reaction Server Actions (Phase 5 C3; one reaction per reader, 2026-12-27). */
export const reactionKindSchema = z.enum(REACTION_KINDS);

/** `kind` is the reader's one reaction to the work; null takes it back. */
export const setReactionSchema = z.object({
  workId: z.uuid(),
  kind: reactionKindSchema.nullable(),
});

export const workIdSchema = z.uuid();

/** Who reacted: one kind or all (null), after the names already shown (their numbers). */
export const PEOPLE_PER_PAGE = 20;
export const listReactionsSchema = z.object({
  workId: z.uuid(),
  kind: reactionKindSchema.nullable(),
  after: z.array(z.uuid()).max(PEOPLE_PER_PAGE),
});
