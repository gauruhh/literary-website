import "server-only";
import { canonicalJson, parseLiteraryDoc, type LiteraryDoc } from "@/lib/content/doc/model";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { WorkKind, WorkLang } from "@/features/works/schema";

/*
 * Admin reads for publishing, chapters, Trash and collections (Phase 3 M4). They run as the
 * signed-in administrator: RLS returns drafts only to an aal2 admin, so anyone else gets
 * nothing. Never used by public pages (those read as anon: src/features/reading).
 */

export type PublicationStatus = "draft" | "published" | "changed";

/** Published, and is the published text the current draft? */
export function publicationStatus(
  status: string,
  draftVersion: number,
  publishedVersion: number | null,
): PublicationStatus {
  if (status !== "published") return "draft";
  return publishedVersion === draftVersion ? "published" : "changed";
}

function sectionStatus(
  status: string,
  draft: { title: string; doc: unknown; manga_doc?: unknown } | null,
  published: { title: string | null; doc: unknown; manga_doc?: unknown },
): PublicationStatus {
  if (status !== "published") return "draft";
  if (!draft) return "published";
  // A manga chapter's published edition is its draft without the private import details.
  const draftPages =
    draft.manga_doc && typeof draft.manga_doc === "object"
      ? Object.fromEntries(Object.entries(draft.manga_doc).filter(([key]) => key !== "import"))
      : (draft.manga_doc ?? null);
  return draft.title === published.title &&
    canonicalJson(draft.doc) === canonicalJson(published.doc) &&
    canonicalJson(draftPages) === canonicalJson(published.manga_doc ?? null)
    ? "published"
    : "changed";
}

export type WorkPublication = {
  id: string;
  slug: string;
  kind: WorkKind;
  lang: WorkLang;
  status: PublicationStatus;
  inTrash: boolean;
  publishedAt: string | null;
  draftTitle: string;
  draftDoc: LiteraryDoc | null;
  draftVersion: number;
  draftSavedAt: string;
};

export async function getWorkPublication(id: string): Promise<WorkPublication | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("works")
    .select(
      "id, slug, kind, lang, status, deleted_at, published_at, published_version, work_drafts(title, doc, version, updated_at)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load the work");
  if (!data || !data.work_drafts) return null;
  const doc = parseLiteraryDoc(data.work_drafts.doc);
  return {
    id: data.id,
    slug: data.slug,
    kind: data.kind,
    lang: data.lang,
    status: publicationStatus(data.status, data.work_drafts.version, data.published_version),
    inTrash: data.deleted_at !== null,
    publishedAt: data.published_at,
    draftTitle: data.work_drafts.title,
    draftDoc: doc.ok ? doc.doc : null,
    draftVersion: data.work_drafts.version,
    draftSavedAt: data.work_drafts.updated_at,
  };
}

export type ChapterRow = {
  id: string;
  slug: string;
  position: number;
  title: string;
  status: PublicationStatus;
  inTrash: boolean;
  part: string | null;
};

/** Chapters of a work in reading order (not those in Trash unless asked). */
export async function listChapters(workId: string, includeTrash = false): Promise<ChapterRow[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("work_sections")
    .select(
      "id, slug, position, status, title, published_doc, published_manga_doc, deleted_at, work_section_drafts(title, doc, manga_doc), work_parts(title)",
    )
    .eq("work_id", workId)
    .order("position", { ascending: true });
  if (!includeTrash) query = query.is("deleted_at", null);
  const { data, error } = await query;
  if (error) throw new Error("Could not load the chapters");
  return data.map((row) => ({
    id: row.id,
    slug: row.slug,
    position: row.position,
    title: row.work_section_drafts?.title ?? row.title ?? row.slug,
    status: sectionStatus(row.status, row.work_section_drafts, {
      title: row.title,
      doc: row.published_doc,
      manga_doc: row.published_manga_doc,
    }),
    inTrash: row.deleted_at !== null,
    part: row.work_parts?.title ?? null,
  }));
}

export type ChapterForEditing = {
  id: string;
  workId: string;
  workSlug: string;
  workTitle: string;
  workKind: WorkKind;
  workStatus: string;
  workInTrash: boolean;
  /** The work's default reading direction (manga and illustrated works). */
  readingDirection: "ltr" | "rtl";
  slug: string;
  lang: WorkLang;
  status: PublicationStatus;
  inTrash: boolean;
  title: string;
  doc: LiteraryDoc;
  docValid: boolean;
  version: number;
  updatedAt: string;
  publishedAt: string | null;
};

export async function getChapterForEditing(
  workId: string,
  sectionId: string,
): Promise<ChapterForEditing | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_sections")
    .select(
      "id, work_id, slug, status, title, published_doc, published_manga_doc, published_at, deleted_at, work_section_drafts(title, doc, manga_doc, version, updated_at), works(slug, kind, lang, status, deleted_at, reading_direction, work_drafts(title))",
    )
    .eq("id", sectionId)
    .eq("work_id", workId)
    .maybeSingle();
  if (error) throw new Error("Could not load the chapter");
  if (!data || !data.work_section_drafts || !data.works) return null;
  const draft = data.work_section_drafts;
  const parsed = parseLiteraryDoc(draft.doc);
  return {
    id: data.id,
    workId: data.work_id,
    workSlug: data.works.slug,
    workTitle: data.works.work_drafts?.title ?? data.works.slug,
    workKind: data.works.kind,
    workStatus: data.works.status,
    workInTrash: data.works.deleted_at !== null,
    readingDirection: data.works.reading_direction === "rtl" ? "rtl" : "ltr",
    slug: data.slug,
    lang: data.works.lang,
    status: sectionStatus(data.status, draft, {
      title: data.title,
      doc: data.published_doc,
      manga_doc: data.published_manga_doc,
    }),
    inTrash: data.deleted_at !== null,
    title: draft.title,
    doc: parsed.ok ? parsed.doc : { type: "doc", content: [] },
    docValid: parsed.ok,
    version: draft.version,
    updatedAt: draft.updated_at,
    publishedAt: data.published_at,
  };
}

export type TrashEntry =
  | { type: "work"; id: string; slug: string; title: string; lang: WorkLang; deletedAt: string }
  | {
      type: "chapter";
      id: string;
      workId: string;
      slug: string;
      title: string;
      workTitle: string;
      lang: WorkLang;
      deletedAt: string;
      workInTrash: boolean;
    };

export async function listTrash(): Promise<TrashEntry[]> {
  const supabase = await createSupabaseServerClient();
  const [works, chapters] = await Promise.all([
    supabase
      .from("works")
      .select("id, slug, lang, deleted_at, work_drafts(title)")
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false }),
    supabase
      .from("work_sections")
      .select(
        "id, work_id, slug, deleted_at, work_section_drafts(title), works(slug, lang, deleted_at, work_drafts(title))",
      )
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false }),
  ]);
  if (works.error || chapters.error) throw new Error("Could not load the Trash");
  const entries: TrashEntry[] = [
    ...works.data.map((row) => ({
      type: "work" as const,
      id: row.id,
      slug: row.slug,
      title: row.work_drafts?.title ?? row.slug,
      lang: row.lang,
      deletedAt: row.deleted_at as string,
    })),
    ...chapters.data.map((row) => ({
      type: "chapter" as const,
      id: row.id,
      workId: row.work_id,
      slug: row.slug,
      title: row.work_section_drafts?.title ?? row.slug,
      workTitle: row.works?.work_drafts?.title ?? row.works?.slug ?? "",
      lang: row.works?.lang ?? "en",
      deletedAt: row.deleted_at as string,
      workInTrash: row.works?.deleted_at !== null,
    })),
  ];
  return entries.sort((a, b) => (a.deletedAt < b.deletedAt ? 1 : -1));
}

/** What permanently deleting a work would also remove (shown before confirming). */
export async function purgeImpact(workId: string) {
  const supabase = await createSupabaseServerClient();
  const count = async (
    table: "work_sections" | "comments" | "collection_items" | "work_revisions",
  ) => {
    const { count: n } = await supabase
      .from(table)
      .select("*", { count: "exact", head: true })
      .eq("work_id", workId);
    return n ?? 0;
  };
  const [chapters, comments, collections, revisions] = await Promise.all([
    count("work_sections"),
    count("comments"),
    count("collection_items"),
    count("work_revisions"),
  ]);
  return { chapters, comments, collections, revisions };
}

/* ── Collections ─────────────────────────────────────────────────────────────────────── */

export type CollectionRow = {
  id: string;
  slug: string;
  kind: "collection" | "series";
  lang: WorkLang;
  title: string;
  status: "draft" | "published";
  entries: number;
};

export async function listCollections(): Promise<CollectionRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("collections")
    .select("id, slug, kind, lang, title, status, collection_items(count)")
    .order("updated_at", { ascending: false });
  if (error) throw new Error("Could not load the collections");
  return data.map((row) => ({
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    lang: row.lang,
    title: row.title,
    status: row.status,
    entries: row.collection_items[0]?.count ?? 0,
  }));
}

export type CollectionDetail = Omit<CollectionRow, "entries"> & {
  description: string | null;
  entries: {
    workId: string;
    position: number;
    slug: string;
    title: string;
    lang: WorkLang;
    published: boolean;
    inTrash: boolean;
  }[];
  candidates: { id: string; title: string; kind: WorkKind; lang: WorkLang }[];
};

export async function getCollection(id: string): Promise<CollectionDetail | null> {
  const supabase = await createSupabaseServerClient();
  const [collection, works] = await Promise.all([
    supabase
      .from("collections")
      .select(
        "id, slug, kind, lang, title, status, description, collection_items(position, work_id, works(slug, status, deleted_at, lang, work_drafts(title)))",
      )
      .eq("id", id)
      .order("position", { referencedTable: "collection_items", ascending: true })
      .maybeSingle(),
    supabase
      .from("works")
      .select("id, kind, lang, slug, work_drafts(title)")
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(500),
  ]);
  if (collection.error || works.error) throw new Error("Could not load the collection");
  const data = collection.data;
  if (!data) return null;
  const inCollection = new Set(data.collection_items.map((item) => item.work_id));
  return {
    id: data.id,
    slug: data.slug,
    kind: data.kind,
    lang: data.lang,
    title: data.title,
    status: data.status,
    description: data.description,
    entries: data.collection_items.map((item) => ({
      workId: item.work_id,
      position: item.position,
      slug: item.works?.slug ?? "",
      title: item.works?.work_drafts?.title ?? item.works?.slug ?? "",
      lang: item.works?.lang ?? "en",
      published: item.works?.status === "published" && item.works.deleted_at === null,
      inTrash: item.works?.deleted_at !== null,
    })),
    candidates: works.data
      .filter((work) => !inCollection.has(work.id))
      .map((work) => ({
        id: work.id,
        title: work.work_drafts?.title ?? work.slug,
        kind: work.kind,
        lang: work.lang,
      })),
  };
}

/* ── Home favourites (D3, migration 17) ──────────────────────────────────────────────── */

export type FavouriteWork = {
  id: string;
  slug: string;
  title: string;
  kind: WorkKind;
  lang: WorkLang;
};

/**
 * The author's favourites in rank order, and the published works that could join them.
 * Only listed works (published, released, not in Trash) can be chosen; the database checks
 * again when the selection is saved.
 */
export async function getHomeFavourites(): Promise<{
  favourites: FavouriteWork[];
  candidates: FavouriteWork[];
}> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("works")
    .select("id, slug, kind, lang, title, featured_rank")
    .eq("status", "published")
    .is("deleted_at", null)
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .limit(500);
  if (error) throw new Error("Could not load the published works");
  const toWork = (row: (typeof data)[number]): FavouriteWork => ({
    id: row.id,
    slug: row.slug,
    title: row.title ?? row.slug,
    kind: row.kind,
    lang: row.lang,
  });
  return {
    favourites: data
      .filter((row) => row.featured_rank !== null)
      .sort((a, b) => a.featured_rank! - b.featured_rank!)
      .map(toWork),
    candidates: data.filter((row) => row.featured_rank === null).map(toWork),
  };
}
