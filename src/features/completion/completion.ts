import { z } from "zod";

/*
 * D5 (Phase 7 P7-5, migration 18): whether a chaptered work is ongoing or complete. Not set is
 * the default and is never shown. Read through the catalogue, which returns the field only
 * once the owner has applied migration 18: until then it is absent and every work is "not
 * set", so the pages keep today's ending placement and show no label.
 */
export const COMPLETION_STATES = ["ongoing", "complete"] as const;
export type Completion = (typeof COMPLETION_STATES)[number];

/** The kinds that may have a status (the database constraint works_completion_kind). */
export const COMPLETION_KINDS = ["story", "manga", "illustrated"] as const;

const completionSchema = z.enum(COMPLETION_STATES);

/** A stored value as a status, or null (not set, absent before the migration, or unknown). */
export function parseCompletion(value: unknown): Completion | null {
  const parsed = completionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The admin choice: the two states, or "unset" to clear the status. */
export const completionChoiceSchema = z.enum(["ongoing", "complete", "unset"]);
