import "server-only";
import { listMedia } from "@/features/media/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseCompletion, type Completion } from "@/features/completion/completion";

export type PartRow = { id: string; title: string; slug: string; coverId: string | null };
export type CoverOption = { id: string; label: string };

/** A work's parts, in order (admin, RLS: aal2). */
export async function listParts(workId: string): Promise<PartRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_parts")
    .select("id, title, slug, cover_media_id")
    .eq("work_id", workId)
    .order("position", { ascending: true });
  if (error) throw new Error("Could not load the parts");
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    coverId: row.cover_media_id,
  }));
}

/** A manga or illustrated work's default reading direction (admin, RLS: aal2). */
export async function readingDirection(workId: string): Promise<"ltr" | "rtl"> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("works")
    .select("reading_direction")
    .eq("id", workId)
    .maybeSingle();
  if (error) throw new Error("Could not load the reading direction");
  return data?.reading_direction === "rtl" ? "rtl" : "ltr";
}

/**
 * D5: a story, manga or illustrated work's completion status (admin, RLS: aal2). `available`
 * is false until the owner applies migration 18 (the column does not exist before it), so the
 * editor works the same before and after the migration.
 */
export async function workCompletion(
  workId: string,
): Promise<{ available: boolean; state: Completion | null }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("works")
    .select("completion")
    .eq("id", workId)
    .maybeSingle();
  if (error) return { available: false, state: null };
  return { available: true, state: parseCompletion(data?.completion) };
}

/** Images that may be a cover here: this work's own images and shared images (database rule). */
export async function coverOptions(workId: string): Promise<CoverOption[]> {
  const media = await listMedia();
  return media
    .filter((item) => item.kind === "image" && (item.workId === workId || item.workId === null))
    .map((item) => ({
      id: item.id,
      label: `${item.filename || item.id}${item.workId === null ? " (shared)" : ""}`,
    }));
}

/** Which part a chapter is in and its cover. */
export async function chapterStructure(
  sectionId: string,
): Promise<{ partId: string | null; coverId: string | null } | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("work_sections")
    .select("part_id, cover_media_id")
    .eq("id", sectionId)
    .maybeSingle();
  return data ? { partId: data.part_id, coverId: data.cover_media_id } : null;
}
