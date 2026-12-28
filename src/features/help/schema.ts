import { z } from "zod";
import { LIMITS } from "../contact/limits";
import { REASONS, REFERENCE_MAX, REFERENCES, TOPICS, type Reason } from "./topics";

const CONTROL = new RegExp("[\\u0000-\\u001f\\u007f]");
const line = z
  .string()
  .trim()
  .max(REFERENCE_MAX)
  .refine((value) => !CONTROL.test(value));

/** One request to Help & Support, checked on the server. */
export const helpSchema = z
  .object({
    locale: z.enum(["ne", "en"]).catch("ne"),
    topic: z.enum(TOPICS),
    reason: z.string(),
    original: line,
    page: line,
    // Typed by anyone and confirmed by nobody: only ever an address to answer to.
    email: z.string().trim().max(LIMITS.email).pipe(z.email()),
    message: z
      .string()
      .transform((value) => value.replace(/\r\n?/g, "\n"))
      .refine((value) => value.trim().length > 0 && value.length <= LIMITS.message),
  })
  .superRefine((input, context) => {
    const missing = (path: string) => context.addIssue({ code: "custom", path: [path] });
    if (!(REASONS[input.topic] as readonly string[]).includes(input.reason)) missing("reason");
    for (const name of ["original", "page"] as const) {
      if (REFERENCES[input.topic][name] === true && input[name] === "") missing(name);
    }
  })
  .transform((input) => ({ ...input, reason: input.reason as Reason }));
export type HelpRequest = z.infer<typeof helpSchema>;
