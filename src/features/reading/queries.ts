import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cacheTags } from "@/lib/cache-tags";
import { docFigures, parseLiteraryDoc, type LiteraryDoc } from "@/lib/content/doc/model";
import type { FigureSources } from "@/lib/content/doc/render";
import type { MangaDoc } from "@/lib/manga/model";
import { mangaDocSchema } from "@/lib/manga/schema";
import { isSlug } from "@/lib/reading/public-address";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { textMinutes } from "./chapters";

type Client = SupabaseClient<Database>;

/*
 * Public reads for the minimal reading pages (Phase 3 M4). Every function runs as `anon`
 * (createSupabasePublicClient), so RLS alone decides what exists: a draft, a work or chapter
 * in Trash, an unpublished chapter or the chapters of an unpublished work simply return
 * nothing. Results are cached and tagged (src/lib/cache-tags.ts); the publishing actions
 * expire the tags.
 *
 * A stored document that fails validation is never rendered: the read throws (nothing is
 * cached) and the reader sees the error page.
 */

export { isSlug };

export type ReadingLang = "ne" | "en" | "mixed";

export type PublishedChapterSummary = {
  slug: string;
  title: string;
  /** The part the chapter belongs to (parts are public once one of their chapters is). */
  part: { slug: string; title: string } | null;
};

export type PublishedWork = {
  id: string;
  slug: string;
  kind: string;
  lang: ReadingLang;
  title: string;
  subtitle: string | null;
  /** The author's own excerpt, if any (used as the page description). */
  excerpt: string | null;
  doc: LiteraryDoc;
  publishedAt: string;
  /** Default reading direction of a manga or illustrated work (M6); readers may change it. */
  readingDirection: "ltr" | "rtl";
  chapters: PublishedChapterSummary[];
  /** FR-19: the original's id when this work is linked to translations, else null. */
  translationGroup: string | null;
};

function validDoc(value: unknown, what: string): LiteraryDoc {
  const parsed = parseLiteraryDoc(value);
  if (!parsed.ok) throw new Error(`Published ${what} did not pass validation`);
  return parsed.doc;
}

export async function getPublishedWork(slug: string): Promise<PublishedWork | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.workSlug(slug));
  if (!isSlug(slug)) return null;
  const work = await readWork(createSupabasePublicClient(), slug);
  if (work) cacheTag(cacheTags.work(work.id));
  return work;
}

/**
 * C7: a work as the signed-in reader may read it (a protected work only with access), with the
 * reader's own session. Never cached: protected content never enters a shared entry.
 */
export async function getReadableWork(slug: string): Promise<PublishedWork | null> {
  if (!isSlug(slug)) return null;
  return readWork(await createSupabaseServerClient(), slug);
}

async function readWork(client: Client, slug: string): Promise<PublishedWork | null> {
  const { data, error } = await client
    .from("works")
    .select(
      "id, slug, kind, lang, title, subtitle, excerpt, published_doc, published_at, reading_direction, translation_group, work_sections(slug, title, position, work_parts(slug, title, position))",
    )
    .eq("slug", slug)
    .order("position", { referencedTable: "work_sections", ascending: true })
    .maybeSingle();
  if (error) throw new Error("Could not load the work");
  if (!data || !data.title || !data.published_at) return null;

  return {
    id: data.id,
    slug: data.slug,
    kind: data.kind,
    lang: data.lang,
    title: data.title,
    subtitle: data.subtitle,
    excerpt: data.excerpt,
    doc: validDoc(data.published_doc, "work"),
    publishedAt: data.published_at,
    readingDirection: data.reading_direction === "rtl" ? "rtl" : "ltr",
    translationGroup: data.translation_group,
    // Reading order: chapters outside parts first, then each part's chapters, parts in order.
    chapters: data.work_sections
      .filter((section) => section.title !== null)
      .map((section) => ({
        slug: section.slug,
        title: section.title as string,
        position: section.position,
        part: section.work_parts,
      }))
      .sort((a, b) => (a.part?.position ?? 0) - (b.part?.position ?? 0) || a.position - b.position)
      .map(({ slug, title, part }) => ({
        slug,
        title,
        part: part ? { slug: part.slug, title: part.title } : null,
      })),
  };
}

export type PublishedChapter = {
  work: PublishedWork;
  /** The chapter's id (its figures are looked up by it, FR-07). */
  id: string;
  slug: string;
  title: string;
  /** The text of a story or essay chapter; null for a manga or illustrated chapter. */
  doc: LiteraryDoc | null;
  /** The published pages of a manga or illustrated chapter (validated). */
  manga: Pick<MangaDoc, "pages" | "style"> | null;
  index: number;
  previous: PublishedChapterSummary | null;
  next: PublishedChapterSummary | null;
};

const PAGED_KINDS = new Set(["manga", "illustrated"]);

function publishedContent(
  kind: string,
  doc: unknown,
  manga: unknown,
): Pick<PublishedChapter, "doc" | "manga"> {
  if (!PAGED_KINDS.has(kind)) return { doc: validDoc(doc, "chapter"), manga: null };
  const parsed = mangaDocSchema.safeParse(manga);
  if (!parsed.success) throw new Error("Published chapter pages did not pass validation");
  return { doc: null, manga: { pages: parsed.data.pages, style: parsed.data.style } };
}

export async function getPublishedChapter(
  workSlug: string,
  chapterSlug: string,
): Promise<PublishedChapter | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.workSlug(workSlug));
  if (!isSlug(workSlug) || !isSlug(chapterSlug)) return null;

  const work = await getPublishedWork(workSlug);
  if (!work) return null;
  cacheTag(cacheTags.work(work.id));
  return readChapter(createSupabasePublicClient(), work, chapterSlug);
}

/** C7: a chapter of a work the reader may read, with their session; never cached. */
export async function getReadableChapter(
  workSlug: string,
  chapterSlug: string,
): Promise<PublishedChapter | null> {
  if (!isSlug(workSlug) || !isSlug(chapterSlug)) return null;
  const work = await getReadableWork(workSlug);
  if (!work) return null;
  return readChapter(await createSupabaseServerClient(), work, chapterSlug);
}

async function readChapter(
  client: Client,
  work: PublishedWork,
  chapterSlug: string,
): Promise<PublishedChapter | null> {
  const index = work.chapters.findIndex((chapter) => chapter.slug === chapterSlug);
  if (index < 0) return null;

  const { data, error } = await client
    .from("work_sections")
    .select("id, slug, title, published_doc, published_manga_doc")
    .eq("work_id", work.id)
    .eq("slug", chapterSlug)
    .maybeSingle();
  if (error) throw new Error("Could not load the chapter");
  if (!data || !data.title) return null;

  return {
    work,
    id: data.id,
    slug: data.slug,
    title: data.title,
    ...publishedContent(work.kind, data.published_doc, data.published_manga_doc),
    index,
    previous: work.chapters[index - 1] ?? null,
    next: work.chapters[index + 1] ?? null,
  };
}

/**
 * The estimated minutes of a whole public chaptered work (STORY-04): its opening text and every
 * published chapter. Null when there is no reliable estimate (pictures, pages, a chapter without
 * words) and for a protected work, whose row is not readable here (C7). Read as `anon` and
 * cached with the work, so the chapters' text is read once per publication, not per visit.
 */
export async function getWorkMinutes(slug: string): Promise<number | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.workSlug(slug));
  const work = await getPublishedWork(slug);
  if (!work) return null;
  cacheTag(cacheTags.work(work.id));
  if (work.chapters.length === 0 || PAGED_KINDS.has(work.kind) || work.kind === "pdf") return null;
  const { data, error } = await createSupabasePublicClient()
    .from("work_sections")
    .select("slug, published_doc")
    .eq("work_id", work.id);
  if (error) throw new Error("Could not load the chapters");
  const docs = new Map(data.map((row) => [row.slug, row.published_doc]));
  const parts: { doc: LiteraryDoc; optional?: boolean }[] = [{ doc: work.doc, optional: true }];
  for (const chapter of work.chapters) {
    if (!docs.has(chapter.slug)) return null;
    parts.push({ doc: validDoc(docs.get(chapter.slug), "chapter") });
  }
  return textMinutes(work, parts);
}

export type PublishedCollection = {
  id: string;
  slug: string;
  kind: "collection" | "series";
  lang: ReadingLang;
  title: string;
  description: string | null;
  /**
   * Every listed entry in the author's order, by work id. Published works only (RLS shows an
   * entry only when its work is published, protected or not); a protected work's row is not
   * readable here (C7), so its embed is empty and `work` is null: the page fills it from the
   * catalogue's allow-listed fields.
   */
  entries: {
    id: string;
    work: { slug: string; title: string; kind: string; lang: ReadingLang } | null;
  }[];
};

export async function getPublishedCollection(slug: string): Promise<PublishedCollection | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.collectionSlug(slug));
  if (!isSlug(slug)) return null;

  const { data, error } = await createSupabasePublicClient()
    .from("collections")
    .select(
      "id, slug, kind, lang, title, description, collection_items(position, work_id, works(id, slug, title, kind, lang))",
    )
    .eq("slug", slug)
    .order("position", { referencedTable: "collection_items", ascending: true })
    .maybeSingle();
  if (error) throw new Error("Could not load the collection");
  if (!data) return null;
  cacheTag(cacheTags.collection(data.id));

  const entries: PublishedCollection["entries"] = [];
  for (const item of data.collection_items) {
    cacheTag(cacheTags.work(item.work_id));
    const work = item.works;
    entries.push({
      id: item.work_id,
      // RLS hides a protected work's row; the embedded work is checked again here.
      work:
        work && work.title
          ? { slug: work.slug, title: work.title, kind: work.kind, lang: work.lang }
          : null,
    });
  }
  return {
    id: data.id,
    slug: data.slug,
    kind: data.kind,
    lang: data.lang,
    title: data.title,
    description: data.description,
    entries,
  };
}

export type CollectionNeighbours = {
  slug: string;
  title: string;
  kind: "collection" | "series";
  lang: ReadingLang;
  previous: { slug: string; title: string; lang: ReadingLang } | null;
  next: { slug: string; title: string; lang: ReadingLang } | null;
};

/**
 * The neighbours of a work in every public collection that lists it (Phase 4 R3: a poem's
 * previous and next in its book). Read as `anon`, so hidden works and collections are never
 * neighbours. Tagged `catalogue`, which every publishing, structure and collection action
 * expires.
 */
export async function getCollectionNeighbours(workId: string): Promise<CollectionNeighbours[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.catalogue);
  cacheTag(cacheTags.work(workId));

  const { data, error } = await createSupabasePublicClient()
    .from("collection_items")
    .select(
      "collections(slug, title, kind, lang, collection_items(position, works(id, slug, title, lang)))",
    )
    .eq("work_id", workId);
  if (error) throw new Error("Could not load the collections of the work");

  const result: CollectionNeighbours[] = [];
  for (const row of data) {
    const collection = row.collections;
    if (!collection) continue;
    const works = [...collection.collection_items]
      .sort((a, b) => a.position - b.position)
      .map((item) => item.works)
      .filter((work): work is { id: string; slug: string; title: string; lang: ReadingLang } =>
        Boolean(work?.title),
      );
    const index = works.findIndex((work) => work.id === workId);
    if (index < 0) continue;
    const pick = (work: (typeof works)[number] | undefined) =>
      work ? { slug: work.slug, title: work.title, lang: work.lang } : null;
    result.push({
      slug: collection.slug,
      title: collection.title,
      kind: collection.kind,
      lang: collection.lang,
      previous: pick(works[index - 1]),
      next: pick(works[index + 1]),
    });
  }
  return result.sort((a, b) => a.slug.localeCompare(b.slug));
}

export type WorkMedia = {
  /** WebP copies of the cover, smallest first (empty without a cover). */
  cover: { id: string; w: number; h: number; alt: { ne: string; en: string } }[];
  /** The served copy of the work's PDF. */
  /** Its served copy; `download` when the work allows readers to download it (FR-11). */
  pdf: { id: string; pages: number; download: boolean } | null;
};

const NO_MEDIA: WorkMedia = { cover: [], pdf: null };

/**
 * The served copies of a public work's cover and PDF (Phase 4 R4), through the narrow
 * `work_served_media` lookup (migration 12): nothing for a work that is not public. Where the
 * lookup is not there yet (migration not applied) or fails, the page shows neither: a failure
 * never reveals anything and is not cached.
 */
export async function getWorkMedia(workId: string): Promise<WorkMedia> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.work(workId));
  return readWorkMedia(createSupabasePublicClient(), workId);
}

/** C7: the served media of a work the reader may read (its PDF only with access); not cached. */
export async function getReadableWorkMedia(workId: string): Promise<WorkMedia> {
  return readWorkMedia(await createSupabaseServerClient(), workId);
}

async function readWorkMedia(client: Client, workId: string): Promise<WorkMedia> {
  const { data, error } = await client.rpc("work_served_media", {
    p_work_id: workId,
  });
  if (error) throw new Error("Could not load the work's media");
  const media: WorkMedia = { cover: [], pdf: null };
  for (const row of data ?? []) {
    if (row.slot === "cover" && row.width && row.height) {
      media.cover.push({
        id: row.id,
        w: row.width,
        h: row.height,
        alt: { ne: row.alt_text_ne ?? "", en: row.alt_text_en ?? "" },
      });
    } else if (row.slot === "pdf" && row.pages && !media.pdf) {
      media.pdf = { id: row.id, pages: row.pages, download: row.download === true };
    }
  }
  return media;
}

/**
 * FR-07: the served copies of the published figures of a work's text (no section) or of one
 * chapter, by image, through the narrow work_figure_media lookup (migration 16): nothing for a
 * work the visitor may not read. Like the cover, a failure throws (never cached) and the page
 * then shows captions only.
 */
export async function getFigureSources(
  workId: string,
  sectionId: string | null,
): Promise<FigureSources> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.work(workId));
  return readFigureSources(createSupabasePublicClient(), workId, sectionId);
}

/** C7: figures of a work the reader may read, with their session; not cached. */
export async function getReadableFigureSources(
  workId: string,
  sectionId: string | null,
): Promise<FigureSources> {
  return readFigureSources(await createSupabaseServerClient(), workId, sectionId);
}

async function readFigureSources(
  client: Client,
  workId: string,
  sectionId: string | null,
): Promise<FigureSources> {
  const { data, error } = await client.rpc("work_figure_media", {
    p_work_id: workId,
    ...(sectionId ? { p_section_id: sectionId } : {}),
  });
  if (error) throw new Error("Could not load the work's figures");
  const sources: FigureSources = {};
  for (const row of data ?? []) {
    if (!row.width || !row.height) continue;
    (sources[row.original_id] ??= []).push({ id: row.id, width: row.width, height: row.height });
  }
  return sources;
}

/**
 * Figures for a page: no lookup at all when the text has none; on any failure, captions only.
 * `readable` uses the reader's session (protected works, never cached).
 */
export function loadFigureSources(
  doc: LiteraryDoc | null,
  workId: string,
  sectionId: string | null,
  readable: boolean,
): Promise<FigureSources> {
  if (!doc || docFigures(doc).length === 0) return Promise.resolve({});
  const read = readable ? getReadableFigureSources : getFigureSources;
  return read(workId, sectionId).catch(() => ({}));
}

/** getWorkMedia for a page: on any failure, no cover and no PDF. */
export const loadWorkMedia = (workId: string): Promise<WorkMedia> =>
  getWorkMedia(workId).catch(() => NO_MEDIA);

/** C7: getReadableWorkMedia for a page: on any failure, no cover and no PDF. */
export const loadReadableWorkMedia = (workId: string): Promise<WorkMedia> =>
  getReadableWorkMedia(workId).catch(() => NO_MEDIA);

export type WorkListing = {
  id: string;
  slug: string;
  kind: string;
  lang: ReadingLang;
  title: string;
  subtitle: string | null;
  /** The owner-written description (the work's excerpt field). */
  excerpt: string | null;
  publishedAt: string;
  accessLevel: "public" | "protected";
  /** FR-19: the original's id when linked to translations, else null. */
  translationGroup: string | null;
};

/**
 * C7: a listed work's catalogue fields by address, through the allow-listed catalogue function
 * (never its text). Cached as `anon`, like the catalogue; the same tags expire it.
 */
export async function getWorkListing(slug: string): Promise<WorkListing | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.workSlug(slug));
  cacheTag(cacheTags.catalogue);
  if (!isSlug(slug)) return null;
  const { data, error } = await createSupabasePublicClient().rpc("catalogue_works", {
    p_slugs: [slug],
  });
  if (error) throw new Error("Could not load the work's catalogue entry");
  const row = data[0];
  if (!row || !row.title || !row.published_at) return null;
  cacheTag(cacheTags.work(row.id));
  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    lang: row.lang,
    title: row.title,
    subtitle: row.subtitle ?? null,
    excerpt: row.excerpt ?? null,
    publishedAt: row.published_at,
    accessLevel: row.access_level,
    translationGroup: row.translation_group ?? null,
  };
}

export type TranslationPartner = {
  id: string;
  slug: string;
  kind: string;
  lang: ReadingLang;
  title: string;
  /** Whether this partner is the original of the group. */
  original: boolean;
};

/**
 * FR-19: the other LISTED works of a translation group (published, not in Trash), from the
 * allow-listed catalogue: titles and addresses only, never text. A protected partner's link
 * leads to its landing page. Cached as `anon`; publishing, withdrawing or linking expires it.
 */
export async function getTranslationPartners(
  workId: string,
  group: string,
): Promise<TranslationPartner[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.catalogue);
  cacheTag(cacheTags.work(workId));
  const { data, error } = await createSupabasePublicClient().rpc("catalogue_works", {});
  if (error) throw new Error("Could not load the translations");
  return data
    .filter((row) => row.translation_group === group && row.id !== workId)
    .filter((row) => row.title && row.published_at)
    .map((row) => ({
      id: row.id,
      slug: row.slug,
      kind: row.kind,
      lang: row.lang,
      title: row.title,
      original: row.id === group,
    }))
    .sort((a, b) => Number(b.original) - Number(a.original) || a.lang.localeCompare(b.lang));
}

/** getTranslationPartners for a page: none when not linked; on any failure, none. */
export const loadTranslationPartners = (
  workId: string,
  group: string | null,
): Promise<TranslationPartner[]> =>
  group ? getTranslationPartners(workId, group).catch(() => []) : Promise.resolve([]);
