import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Priority } from "./categories";
import type { SupportFilter } from "./filter";
import { requestSchema } from "./shape";

/** A request as the administrator sees it (migration 25); a guest's address is there to answer to. */
const caseSchema = requestSchema.extend({
  priority: z.enum(["urgent", "high", "normal", "low"] satisfies Priority[]),
  user: z.uuid().nullable(),
  reader: z.string().nullable(),
  email: z.string().nullable(),
  locale: z.enum(["ne", "en"]),
  /** The final closure; the 12 months count from it. */
  closed: z.string().nullable(),
  /** The reminder it is at and not looked at since (quiet.ts); 0: nothing to do. */
  quiet: z.number(),
  quiet_days: z.number(),
  reviewed: z.string().nullable(),
  /** Privacy, legal matters, disputes and appeals. */
  individual: z.boolean(),
  first: z.string().nullable(),
});
export type SupportCase = z.infer<typeof caseSchema>;
const PAGE = 30;

/** Null: the database does not have it yet. */
export async function listRequests(filter: SupportFilter) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("support_list", {
    p_view: filter.view,
    p_page: filter.page,
    ...(filter.category ? { p_category: filter.category } : {}),
    ...(filter.priority ? { p_priority: filter.priority } : {}),
    ...(filter.quiet ? { p_quiet: filter.quiet } : {}),
    ...(filter.find ? { p_find: filter.find } : {}),
  });
  if (error?.code === "PGRST202") return null;
  if (error) throw new Error(`Could not load the requests (${error.code})`);
  const items = z.array(caseSchema).parse(data);
  return { items: items.slice(0, PAGE), more: items.length > PAGE };
}

export async function requestCase(ref: string): Promise<SupportCase | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("support_case", { p_ref: ref });
  if (error) {
    if (error.code === "PGRST202") return null;
    throw new Error(`Could not load the request (${error.code})`);
  }
  return data ? caseSchema.parse(data) : null;
}
