import { z } from "zod";

/** The five reactions (FR-14; the owner's provisional labels are in messages/*.json). */
export const REACTION_KINDS = [
  "loved",
  "heartbreaking",
  "thought_provoking",
  "beautiful",
  "emotional",
] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];

/**
 * D4 (owner, 2026-12-17): each reaction is shown as its emoji with its count; its label
 * (messages, Reactions.*) is the accessible name. Presentation only: ids and data unchanged.
 */
export const REACTION_EMOJI: Readonly<Record<ReactionKind, string>> = {
  loved: "❤️",
  heartbreaking: "💔",
  thought_provoking: "🤔",
  beautiful: "✨",
  emotional: "🥹",
};
export type ReactionCounts = Record<ReactionKind, number>;

export const reactionKindSchema = z.enum(REACTION_KINDS);

export const toggleReactionSchema = z.object({
  workId: z.uuid(),
  kind: reactionKindSchema,
  on: z.boolean(),
});

export const workIdSchema = z.uuid();

export const emptyCounts = (): ReactionCounts => ({
  loved: 0,
  heartbreaking: 0,
  thought_provoking: 0,
  beautiful: 0,
  emotional: 0,
});
