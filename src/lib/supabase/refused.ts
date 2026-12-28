/** Why an account may not take part just now (private.require_part, migration 24). */
export type Refusal = "suspended" | "paused" | "terms";

export const refusal = (code: string | undefined): Refusal | null =>
  code === "PT403" ? "suspended" : code === "PT423" ? "paused" : code === "PT428" ? "terms" : null;
export const isRefusal = (value: unknown): value is Refusal =>
  value === "suspended" || value === "paused" || value === "terms";
