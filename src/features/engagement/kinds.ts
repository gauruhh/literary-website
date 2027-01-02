/** The five reactions (FR-14). No validation library here: the readers' island imports this. */
export const REACTION_KINDS = [
  "loved",
  "heartbreaking",
  "thought_provoking",
  "beautiful",
  "emotional",
] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];

/** Each reaction's emoji; its name is in messages (Reactions.*). Stored ids never change. */
export const REACTION_EMOJI: Readonly<Record<ReactionKind, string>> = {
  loved: "❤️",
  heartbreaking: "💔",
  thought_provoking: "🤔",
  beautiful: "✨",
  emotional: "🥹",
};
export type ReactionCounts = Record<ReactionKind, number>;

export const emptyCounts = (): ReactionCounts => ({
  loved: 0,
  heartbreaking: 0,
  thought_provoking: 0,
  beautiful: 0,
  emotional: 0,
});

export const totalOf = (counts: ReactionCounts) =>
  REACTION_KINDS.reduce((sum, kind) => sum + counts[kind], 0);

/** The most used reactions, at most three; equal ones keep the usual order. */
export const mostUsed = (counts: ReactionCounts): ReactionKind[] =>
  REACTION_KINDS.filter((kind) => counts[kind] > 0)
    .sort((a, b) => counts[b] - counts[a])
    .slice(0, 3);

/** The totals once one reader's `before` has become `after`. */
export function replaceIn(
  counts: ReactionCounts,
  before: readonly ReactionKind[],
  after: readonly ReactionKind[],
): ReactionCounts {
  const next = { ...counts };
  for (const kind of before) next[kind] = Math.max(0, next[kind] - 1);
  for (const kind of after) next[kind] += 1;
  return next;
}
