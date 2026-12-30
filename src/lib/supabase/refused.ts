/**
 * Why an account may not take part just now (private.require_part, migrations 24 and 31). "terms": a
 * question waits on /account/terms, about updated Terms (428) or about the age (412).
 */
export type Refusal = "suspended" | "paused" | "terms";

export const refusal = (code: string | undefined): Refusal | null =>
  code === "PT403"
    ? "suspended"
    : code === "PT423"
      ? "paused"
      : code === "PT428" || code === "PT412"
        ? "terms"
        : null;
export const isRefusal = (value: unknown): value is Refusal =>
  value === "suspended" || value === "paused" || value === "terms";
