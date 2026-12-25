import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** A work's public catalogue entry, read with the reader's own session. */
export async function catalogueEntry(slug: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("catalogue_works", { p_slugs: [slug] });
  if (error) throw new Error("Could not load the work's catalogue entry");
  return data[0] ?? null;
}

/**
 * Whether this reader once had access to the work and no longer has it (P7-6 B). From the
 * caller's own grants only (`my_work_grants` answers for the signed-in reader), as a yes or no:
 * never why it ended. A failed read says no: the key form alone is always correct.
 *
 * Known limit: when the administrator removes one reader's grant, the database deletes the row
 * (migration 14), so that reader sees the ordinary key form.
 */
export async function accessEnded(workId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_work_grants");
  if (error) return false;
  return data.some((grant) => grant.work_id === workId && !grant.current);
}
