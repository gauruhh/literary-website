/**
 * Open requests that are pointed out to the administrator (owner, 2026-12-29 and 2026-12-30). A
 * privacy request after 7, 14 and 21 days since it arrived, any other after 30, 60 and 90 days
 * without news. The database works the step out (migration 30); nothing closes or deletes because
 * of it, and an earlier date set by law always comes first.
 */
export const QUIET = {
  7: { name: "7 days", ask: "First reminder", privacy: true },
  14: { name: "14 days", ask: "High priority: answer it", privacy: true },
  21: { name: "21 days", ask: "Urgent: answer it now", privacy: true },
  30: { name: "30 days", ask: "Reminder", privacy: false },
  60: { name: "60 days", ask: "Review it", privacy: false },
  90: { name: "90 days", ask: "Decide whether to close it", privacy: false },
} as const;
export type QuietStep = keyof typeof QUIET;
export const isQuietStep = (value: number): value is QuietStep => Object.hasOwn(QUIET, value);
/** The last step of each kind. */
export const isLastStep = (step: QuietStep) => step === 21 || step === 90;

/** For the filter and the list: what the days are counted from. */
export const quietName = (step: QuietStep) =>
  QUIET[step].privacy ? `Privacy: ${QUIET[step].name}` : `${QUIET[step].name} without news`;

/** Before migration 30 the first three are not there. */
type Counts = Partial<Record<`quiet${QuietStep}`, number>>;

/** The steps that have requests, the most urgent first. */
export const quietLines = (counts: Counts) =>
  ([21, 90, 14, 60, 7, 30] as const)
    .map((step) => ({ step, count: counts[`quiet${step}`] ?? 0 }))
    .filter(({ count }) => count > 0);
