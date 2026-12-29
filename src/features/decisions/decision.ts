import { policyValues } from "@/config/policy-values";

/** The clock a decision's dates are written in: the author's, one for everybody. */
export const DECISION_CLOCK = "Australia/Sydney";

/** Warning · no comments for 24 hours · for 7 days · suspended for 30 days · for good. */
export const LEVELS = [1, 2, 3, 4, 5] as const;
export type Level = (typeof LEVELS)[number];
export const isLevel = (value: unknown): value is Level =>
  (LEVELS as readonly unknown[]).includes(value);

/** One of the reader's own decisions as the database gives it (public.account_decisions). */
export type Decision = {
  id: string;
  level: Level;
  /** Written by the author for this reader, shown as it is. */
  reason: string;
  madeAt: string;
  endsAt: string | null;
  overAt: string | null;
  overHow: string | null;
};
export type Appeal = {
  body: string;
  createdAt: string;
  outcome: string | null;
  answer: string | null;
  /** Looked at again after an answer. */
  reopened: boolean;
};

/** Whether something is still restricted; the database compares the same way for every request. */
export const holds = ({ level, endsAt, overAt }: Decision, now: Date) =>
  level > 1 && overAt === null && (endsAt === null || now.getTime() < Date.parse(endsAt));

const DAY = 86_400_000;
/** One appeal for each decision, for 90 days or while it applies, whichever is longer (the database
 *  decides). */
export const canAppeal = (decision: Decision, now: Date) =>
  decision.overHow !== "reversed" &&
  (holds(decision, now) ||
    now.getTime() - Date.parse(decision.madeAt) < policyValues.appealDays * DAY);

/** Why a decision no longer applies, as a key of the wording; null while it does. */
export function ending(decision: Decision, now: Date) {
  if (decision.overHow === "ended_early" || decision.overHow === "reversed")
    return decision.overHow;
  if (decision.overHow === "replaced") return "over";
  return decision.level > 1 && !holds(decision, now) ? "time_over" : null;
}
