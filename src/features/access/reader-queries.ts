import "server-only";
import { getReadableWorkMedia } from "@/features/reading/queries";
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

/**
 * The protected works this reader can open now, with what the catalogue already says about them,
 * their covers and their chapters (for "Continue reading"). Everything is read with the reader's
 * own session: the database returns the chapters and the cover copies of a work only to someone
 * who may read it, so a work whose access ended gives nothing here. Never cached.
 */
export async function myProtectedWorks() {
  const supabase = await createSupabaseServerClient();
  const { data: grants, error } = await supabase.rpc("my_work_grants");
  if (error) return null;
  const current = grants.filter((grant) => grant.current && grant.slug && grant.title);
  if (current.length === 0) return [];
  const { data } = await supabase
    .from("works")
    .select("id, kind, lang, work_sections(slug, title, position)")
    .in(
      "id",
      current.map((grant) => grant.work_id),
    )
    .order("position", { referencedTable: "work_sections", ascending: true });
  const details = new Map((data ?? []).map((work) => [work.id, work]));
  return Promise.all(
    current.map(async ({ work_id: id, slug, title }) => {
      const work = details.get(id);
      return {
        id,
        slug,
        title,
        kind: work?.kind ?? null,
        lang: work?.lang ?? null,
        chapters: (work?.work_sections ?? []).flatMap((chapter) =>
          chapter.title ? [{ slug: chapter.slug, title: chapter.title }] : [],
        ),
        cover: await getReadableWorkMedia(id).then(
          (media) => media.cover,
          () => [],
        ),
      };
    }),
  );
}
