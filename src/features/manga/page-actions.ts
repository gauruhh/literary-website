"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { mangaImportLimits as L } from "@/config/media";
import { docMedia, type MangaDoc, type MangaPageEntry } from "@/lib/manga/model";
import { mangaDocSchema } from "@/lib/manga/schema";
import { SESSION_ENDED, adminSession, type Supabase } from "@/features/media/server";

/*
 * Image and PDF pages of a manga or illustrated chapter (Phase 3 M5, plan 2.1 and requirement
 * 6). Pages are added from media already uploaded to this work (the upload pipeline checked,
 * re-encoded and stored them); a page refers only to DERIVED files (WebP variants, the served
 * PDF copy), never to an original. The document, including its `media` list, is built here on
 * the server (R1), validated with zod, and saved version-checked through save_manga_draft
 * (which keeps a revision). The database checks again that every file belongs to this work.
 */

const uuid = z.uuid();
const version = z.coerce.number().int().min(1);

export type PagesState = { error?: string; done?: string };

type Chapter = { title: string; version: number; doc: MangaDoc };

/** Filename and owning work of media rows: not readable directly, only through this function. */
async function details(supabase: Supabase, ids: string[]) {
  const { data, error } = await supabase.rpc("admin_media_details", { p_ids: ids });
  if (error || !data) return null;
  return new Map(data.map((row) => [row.id, row]));
}

async function chapter(supabase: Supabase, workId: string, sectionId: string) {
  const { data } = await supabase
    .from("work_sections")
    .select(
      "id, deleted_at, works(kind, deleted_at), work_section_drafts(title, version, manga_doc)",
    )
    .eq("id", sectionId)
    .eq("work_id", workId)
    .maybeSingle();
  if (!data || data.deleted_at || !data.works || data.works.deleted_at) return null;
  if (data.works.kind !== "manga" && data.works.kind !== "illustrated") return null;
  const draft = data.work_section_drafts;
  if (!draft) return null;
  const parsed = mangaDocSchema.safeParse(
    draft.manga_doc ?? { type: "manga", pages: [], media: [] },
  );
  if (!parsed.success) return "invalid" as const;
  return { title: draft.title, version: draft.version, doc: parsed.data } satisfies Chapter;
}

async function save(
  supabase: Supabase,
  sectionId: string,
  current: Chapter,
  expected: number,
  pages: MangaPageEntry[],
): Promise<PagesState | null> {
  const doc = mangaDocSchema.safeParse({
    ...current.doc,
    pages,
    media: docMedia(pages, current.doc.style),
  });
  if (!doc.success) return { error: "The pages could not be saved: they did not pass validation." };
  const { data, error } = await supabase.rpc("save_manga_draft", {
    p_section_id: sectionId,
    p_expected_version: expected,
    p_title: current.title,
    p_manga_doc: doc.data,
  });
  const result = data?.[0];
  if (error || !result) {
    return {
      error:
        error?.code === "42501"
          ? SESSION_ENDED
          : "The pages could not be saved. Nothing was changed; try again.",
    };
  }
  if (result.outcome === "conflict") {
    return { error: "The chapter changed since this page was loaded. Reload it and try again." };
  }
  return null;
}

/** A page id that is not yet used in the chapter. */
function freshId(prefix: string, used: Set<string>): string {
  for (let n = used.size + 1; ; n += 1) {
    const id = `${prefix}${n}`;
    if (!used.has(id)) {
      used.add(id);
      return id;
    }
  }
}

const addImagesSchema = z.object({
  workId: uuid,
  sectionId: uuid,
  version,
  media: z.array(uuid).min(1).max(L.maxPages),
});

/** Adds image pages (in file-name order) after the chapter's existing pages. */
export async function addImagePages(_: PagesState, formData: FormData): Promise<PagesState> {
  const session = await adminSession();
  if (!session) return { error: SESSION_ENDED };
  const input = addImagesSchema.safeParse({
    workId: formData.get("workId"),
    sectionId: formData.get("sectionId"),
    version: formData.get("version"),
    media: formData.getAll("media"),
  });
  if (!input.success) return { error: "Choose at least one image." };
  const { supabase } = session;
  const current = await chapter(supabase, input.data.workId, input.data.sectionId);
  if (!current) return { error: "This chapter no longer exists." };
  if (current === "invalid") return { error: "The stored chapter did not pass validation." };

  const { data: rows, error } = await supabase
    .from("media")
    .select("id, kind, role, width, height, alt_text_ne, alt_text_en, variants")
    .in("id", input.data.media);
  const owners = await details(supabase, input.data.media);
  if (error || !owners) return { error: "The images could not be read. Try again." };
  const variantList = z
    .array(z.object({ id: uuid, width: z.number().int().positive() }).loose())
    .min(1);
  const images = [];
  for (const media of rows ?? []) {
    const owner = owners.get(media.id);
    const row = { ...media, filename: owner?.filename ?? null, work_id: owner?.work_id ?? null };
    if (row.kind !== "image" || row.role !== "original" || row.work_id !== input.data.workId) {
      return { error: "Only images uploaded to this work can become its pages." };
    }
    const variants = variantList.safeParse((row.variants as { webp?: unknown } | null)?.webp);
    if (!variants.success || !row.width || !row.height) {
      return { error: `“${row.filename ?? row.id}” has no prepared versions to show.` };
    }
    images.push({ row, variants: variants.data });
  }
  if (images.length !== new Set(input.data.media).size) {
    return { error: "Some images no longer exist. Reload the page." };
  }
  if (current.doc.pages.length + images.length > L.maxPages) {
    return { error: `A chapter has at most ${L.maxPages} pages.` };
  }

  // Requirement 6: ordered by file name (numbers in names compare as numbers), then adjustable.
  const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  images.sort((a, b) => collator.compare(a.row.filename ?? "", b.row.filename ?? ""));
  const used = new Set(current.doc.pages.map((page) => page.id));
  const added: MangaPageEntry[] = images.map(({ row, variants }) => ({
    id: freshId("img", used),
    img: [...variants]
      .sort((a, b) => a.width - b.width)
      .map((variant) => ({ id: variant.id, w: variant.width })),
    w: row.width!,
    h: row.height!,
    alt: { ne: row.alt_text_ne ?? "", en: row.alt_text_en ?? "" },
  }));
  const failed = await save(supabase, input.data.sectionId, current, input.data.version, [
    ...current.doc.pages,
    ...added,
  ]);
  if (failed) return failed;
  refresh();
  return { done: `${added.length} image page${added.length === 1 ? "" : "s"} added.` };
}

const addPdfSchema = z.object({ workId: uuid, sectionId: uuid, version, media: uuid });

/** Adds every page of a PDF (its served copy) after the chapter's existing pages. */
export async function addPdfPages(_: PagesState, formData: FormData): Promise<PagesState> {
  const session = await adminSession();
  if (!session) return { error: SESSION_ENDED };
  const input = addPdfSchema.safeParse({
    workId: formData.get("workId"),
    sectionId: formData.get("sectionId"),
    version: formData.get("version"),
    media: formData.get("media"),
  });
  if (!input.success) return { error: "Choose a PDF." };
  const { supabase } = session;
  const current = await chapter(supabase, input.data.workId, input.data.sectionId);
  if (!current) return { error: "This chapter no longer exists." };
  if (current === "invalid") return { error: "The stored chapter did not pass validation." };

  const { data: row } = await supabase
    .from("media")
    .select("id, kind, role, pages, variants")
    .eq("id", input.data.media)
    .maybeSingle();
  const owner = (await details(supabase, [input.data.media]))?.get(input.data.media);
  if (
    !row ||
    row.kind !== "pdf" ||
    row.role !== "original" ||
    owner?.work_id !== input.data.workId
  ) {
    return { error: "Only PDFs uploaded to this work can become its pages." };
  }
  const copy = z
    .object({ pdf: z.object({ id: uuid }).loose() })
    .loose()
    .safeParse(row.variants);
  if (!copy.success || !row.pages) return { error: "This PDF has no prepared copy to show." };
  if (current.doc.pages.length + row.pages > L.maxPages) {
    return { error: `A chapter has at most ${L.maxPages} pages; this PDF has ${row.pages}.` };
  }
  const used = new Set(current.doc.pages.map((page) => page.id));
  const added: MangaPageEntry[] = Array.from({ length: row.pages }, (_, i) => ({
    id: freshId("pdf", used),
    pdf: copy.data.pdf.id,
    n: i + 1,
    w: null,
    h: null,
  }));
  const failed = await save(supabase, input.data.sectionId, current, input.data.version, [
    ...current.doc.pages,
    ...added,
  ]);
  if (failed) return failed;
  refresh();
  return { done: `${added.length} PDF page${added.length === 1 ? "" : "s"} added.` };
}

const removeSchema = z.object({
  workId: uuid,
  sectionId: uuid,
  version,
  pageId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
});

/** Removes one page from the draft (its files stay in the media library). */
export async function removeMangaPage(_: PagesState, formData: FormData): Promise<PagesState> {
  const session = await adminSession();
  if (!session) return { error: SESSION_ENDED };
  const input = removeSchema.safeParse({
    workId: formData.get("workId"),
    sectionId: formData.get("sectionId"),
    version: formData.get("version"),
    pageId: formData.get("pageId"),
  });
  if (!input.success) return { error: "The request could not be read." };
  const { supabase } = session;
  const current = await chapter(supabase, input.data.workId, input.data.sectionId);
  if (!current) return { error: "This chapter no longer exists." };
  if (current === "invalid") return { error: "The stored chapter did not pass validation." };
  const pages = current.doc.pages.filter((page) => page.id !== input.data.pageId);
  if (pages.length === current.doc.pages.length) return { error: "This page no longer exists." };
  const failed = await save(supabase, input.data.sectionId, current, input.data.version, pages);
  if (failed) return failed;
  refresh();
  return { done: "Page removed. Its file stays in the media library." };
}

const restoreSchema = z.object({ workId: uuid, sectionId: uuid, revisionId: uuid, version });

/**
 * Restores an earlier version of a manga chapter's pages into the private draft (database:
 * version-checked, the current pages kept first as "before restoring", the appearance
 * confirmation withdrawn, file references re-checked). The published edition is unchanged
 * until the chapter is confirmed and published again.
 */
export async function restoreMangaRevision(_: PagesState, formData: FormData): Promise<PagesState> {
  const session = await adminSession();
  if (!session) return { error: SESSION_ENDED };
  const input = restoreSchema.safeParse({
    workId: formData.get("workId"),
    sectionId: formData.get("sectionId"),
    revisionId: formData.get("revisionId"),
    version: formData.get("version"),
  });
  if (!input.success) return { error: "The request could not be read." };
  const { supabase } = session;
  const current = await chapter(supabase, input.data.workId, input.data.sectionId);
  if (!current) return { error: "This chapter no longer exists." };
  const { data, error } = await supabase
    .rpc("restore_section_revision", {
      p_section_id: input.data.sectionId,
      p_revision_id: input.data.revisionId,
      p_expected_version: input.data.version,
    })
    .single();
  if (error || !data) {
    return {
      error:
        error?.code === "42501"
          ? SESSION_ENDED
          : error?.code === "23514" || error?.code === "23503"
            ? "This version uses files that no longer belong to the work, so it cannot be restored."
            : "The version could not be restored. Nothing was changed.",
    };
  }
  if (data.outcome === "conflict") {
    return { error: "The chapter changed since this page was loaded. Reload it and try again." };
  }
  refresh();
  return { done: "The earlier version was restored. Confirm its pages before publishing." };
}
