import { z } from "zod";
import { LIMITS } from "./limits";

/** The contact form (Phase 7 branding, 2026-12-28), checked on the server. */

const CONTROL = new RegExp("[\\u0000-\\u001f\\u007f]");

export const contactSchema = z.object({
  locale: z.enum(["ne", "en"]).catch("ne"),
  // One line: it is also used in the message's subject.
  name: z
    .string()
    .trim()
    .min(1)
    .max(LIMITS.name)
    .refine((value) => !CONTROL.test(value)),
  // The author answers to this address, so it has to be one address and nothing else.
  email: z.string().trim().max(LIMITS.email).pipe(z.email()),
  // The words exactly as written; only an empty message is refused.
  message: z
    .string()
    .transform((value) => value.replace(/\r\n?/g, "\n"))
    .refine((value) => value.trim().length > 0 && value.length <= LIMITS.message),
});

export type ContactField = "name" | "email" | "message";
export type ContactAnswer = "sent" | "invalid" | "failed" | "limited" | "unavailable";
export type ContactState = {
  answer?: ContactAnswer;
  /** The fields to correct. */
  fields?: ContactField[];
  /** What the reader typed, given back to their own page after a refused or failed attempt. */
  values?: Record<ContactField, string>;
};
