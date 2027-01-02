import { z } from "zod";
import { CATEGORY_KEYS } from "./categories";

/** One request with its conversation, as public.support_open gives it (migration 25). */
const picture = z.object({ id: z.uuid(), width: z.number(), height: z.number() });
export const requestSchema = z.object({
  id: z.uuid(),
  ref: z.string(),
  category: z.enum(CATEGORY_KEYS),
  status: z.enum(["submitted", "review", "waiting", "resolved", "closed"]),
  created: z.string(),
  last: z.string(),
  hidden: z.boolean(),
  reopen_until: z.string().nullable(),
  messages: z
    .array(
      z.object({
        id: z.uuid(),
        author: z.boolean(),
        body: z.string(),
        at: z.string(),
        files: z.array(picture),
      }),
    )
    .default([]),
});
export type SupportRequest = z.infer<typeof requestSchema>;

export const readRequest = (data: unknown): SupportRequest | null =>
  requestSchema.safeParse(data).data ?? null;

/** How many more pictures a request takes: three in all. */
export const pictureRoom = (request: SupportRequest) =>
  3 - request.messages.reduce((sum, message) => sum + message.files.length, 0);
