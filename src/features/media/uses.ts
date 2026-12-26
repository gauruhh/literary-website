import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * Where a file of the library is used (P7-7 F). The database itself refuses to delete a cover, a
 * PDF or a manga page that is in use, but not a picture placed inside a text (figures came later),
 * so the checks here cover every place: present works, chapters, drafts, saved versions and
 * collections. Trashed works count too: they can be restored.
 */

/** One work or collection that uses the file, and as what. */
export type MediaUse = {
  id: string;
  type: "work" | "collection";
  title: string;
  lang: string | null;
  inTrash: boolean;
  as: string[];
};

const WORK = "id, slug, lang, deleted_at, work_drafts(title)" as const;
type WorkRef = {
  id: string;
  slug: string;
  lang: string;
  deleted_at: string | null;
  work_drafts: { title: string } | null;
};

/**
 * Everything that uses one file, or null when it could not be established completely. Manga pages
 * name the file's prepared copies, never the original: `copyId` is any one of them (a page lists
 * them all).
 */
export async function usesOf(
  mediaId: string,
  copyId: string | undefined,
): Promise<MediaUse[] | null> {
  const supabase = await createSupabaseServerClient();
  // Figures are always top-level blocks of a text (doc/model.ts), so containment finds them all.
  const figure = { content: [{ type: "figure", attrs: { mediaId } }] };
  const page = { media: [copyId ?? mediaId] };
  const answers = await Promise.all([
    supabase.from("works").select(WORK).eq("cover_media_id", mediaId),
    supabase.from("works").select(WORK).eq("pdf_media_id", mediaId),
    supabase.from("works").select(WORK).contains("published_media_ids", [mediaId]),
    supabase.from("work_sections").select(`works(${WORK})`).eq("cover_media_id", mediaId),
    supabase
      .from("work_sections")
      .select(`works(${WORK})`)
      .contains("published_media_ids", [mediaId]),
    supabase.from("work_sections").select(`works(${WORK})`).contains("published_manga_doc", page),
    supabase.from("work_parts").select(`works(${WORK})`).eq("cover_media_id", mediaId),
    supabase.from("collections").select("id, title, lang").eq("cover_media_id", mediaId),
    supabase.from("work_drafts").select(`works(${WORK})`).contains("doc", figure),
    supabase
      .from("work_section_drafts")
      .select(`work_sections(works(${WORK}))`)
      .contains("doc", figure),
    supabase
      .from("work_section_drafts")
      .select(`work_sections(works(${WORK}))`)
      .contains("manga_doc", page),
    supabase.from("work_revisions").select(`works(${WORK})`).contains("doc", figure),
    supabase.from("work_revisions").select(`works(${WORK})`).contains("manga_doc", page),
  ]);
  if (answers.some((answer) => answer.error)) return null;
  const [
    covers,
    pdfs,
    figures,
    chapters,
    chapterFigures,
    pages,
    parts,
    shelves,
    drafts,
    chapterDrafts,
    draftPages,
    versions,
    versionPages,
  ] = answers;

  const uses = new Map<string, MediaUse>();
  const add = (work: WorkRef | null | undefined, as: string) => {
    if (!work) return;
    const known = uses.get(work.id) ?? {
      id: work.id,
      type: "work" as const,
      title: work.work_drafts?.title ?? work.slug,
      lang: work.lang === "mixed" ? null : work.lang,
      inTrash: work.deleted_at !== null,
      as: [],
    };
    if (!known.as.includes(as)) known.as.push(as);
    uses.set(work.id, known);
  };
  for (const work of covers.data ?? []) add(work, "cover");
  for (const work of pdfs.data ?? []) add(work, "PDF");
  for (const work of figures.data ?? []) add(work, "picture in the published text");
  for (const row of chapters.data ?? []) add(row.works, "chapter cover");
  for (const row of chapterFigures.data ?? []) add(row.works, "picture in a published chapter");
  for (const row of pages.data ?? []) add(row.works, "manga page");
  for (const row of parts.data ?? []) add(row.works, "part cover");
  for (const row of drafts.data ?? []) add(row.works, "picture in the draft");
  for (const row of chapterDrafts.data ?? []) {
    add(row.work_sections?.works, "picture in a chapter's draft");
  }
  for (const row of draftPages.data ?? []) {
    add(row.work_sections?.works, "manga page of a draft");
  }
  for (const row of [...(versions.data ?? []), ...(versionPages.data ?? [])]) {
    add(row.works, "in a saved version");
  }
  for (const shelf of shelves.data ?? []) {
    uses.set(shelf.id, {
      id: shelf.id,
      type: "collection",
      title: shelf.title,
      lang: shelf.lang === "mixed" ? null : shelf.lang,
      inTrash: false,
      as: ["cover"],
    });
  }
  return [...uses.values()];
}

/**
 * The files in use now, for the library's list: covers, PDFs, manga pages and pictures in drafts
 * and published texts. Saved versions are left out here (there can be hundreds); a file's own
 * page, and every deletion, checks them as well. Null when it could not be established. Holds
 * originals and, for manga pages, prepared copies: ask with `inUse` (filter.ts).
 */
export async function usedNow(): Promise<Set<string> | null> {
  const supabase = await createSupabaseServerClient();
  const withFigure = { content: [{ type: "figure" }] };
  const answers = await Promise.all([
    supabase.from("works").select("cover_media_id, pdf_media_id, published_media_ids"),
    supabase
      .from("work_sections")
      .select("cover_media_id, published_media_ids, pages:published_manga_doc->media"),
    supabase.from("work_parts").select("cover_media_id").not("cover_media_id", "is", null),
    supabase.from("collections").select("cover_media_id").not("cover_media_id", "is", null),
    supabase.from("work_section_drafts").select("pages:manga_doc->media"),
    supabase.from("work_drafts").select("doc").contains("doc", withFigure),
    supabase.from("work_section_drafts").select("doc").contains("doc", withFigure),
  ]);
  if (answers.some((answer) => answer.error)) return null;
  const used = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === "string") used.add(value);
    else if (Array.isArray(value)) value.forEach(add);
  };
  for (const row of answers.flatMap((answer) => answer.data as Record<string, unknown>[])) {
    add(row["cover_media_id"]);
    add(row["pdf_media_id"]);
    add(row["published_media_ids"]);
    add(row["pages"]);
    const blocks = (row["doc"] as { content?: { attrs?: { mediaId?: unknown } }[] } | undefined)
      ?.content;
    for (const block of blocks ?? []) add(block.attrs?.mediaId);
  }
  return used;
}
