export type AccountDecision = {
  kind: "warning" | "commentsPaused" | "restricted" | "suspended";
  /** Written by the author for this reader, shown as it is. */
  reason: string;
  /** ISO moments. */
  decidedAt: string;
  /** Missing: no end. */
  until?: string;
};

/** Whether it still holds: one that has run its time is over by itself, to the second. */
export const holds = ({ until }: AccountDecision, now: Date) =>
  until === undefined || now.getTime() < Date.parse(until);

const DAY = 86_400_000;
/** The whole days it lasts; a change of the clock in between does not make it another number. */
export const daysOf = ({ decidedAt, until }: AccountDecision) =>
  until === undefined ? null : Math.round((Date.parse(until) - Date.parse(decidedAt)) / DAY);
