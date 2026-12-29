/**
 * Requests without news (owner, 2026-12-29): what the administrator is asked to do after how many
 * days. The database works the step out (migration 25); nothing closes or deletes because of it.
 */
export const QUIET = {
  30: { name: "30 days", ask: "Reminder" },
  60: { name: "60 days", ask: "Review it" },
  90: { name: "90 days", ask: "Decide whether to close it" },
} as const;
export type QuietStep = keyof typeof QUIET;
export const isQuietStep = (value: number): value is QuietStep => Object.hasOwn(QUIET, value);

type Counts = Record<`quiet${QuietStep}`, number>;

/** The steps that have requests, the longest wait first. */
export const quietLines = (counts: Counts) =>
  ([90, 60, 30] as const)
    .map((step) => ({ step, count: counts[`quiet${step}`] }))
    .filter(({ count }) => count > 0);
