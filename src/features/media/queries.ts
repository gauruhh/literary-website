import "server-only";
import { cache } from "react";
import { storageBudget } from "@/config/media";
import { listObjects } from "@/lib/media/storage-rest";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * Admin reads for the media panel. They run as the signed-in aal2 administrator: RLS returns
 * every media row only to them, and the private columns (file location, name, fingerprint,
 * owner) come from admin_media_details(), which checks aal2 itself (OI-22).
 */

export type MediaVariant = {
  id: string;
  width: number | null;
  height: number | null;
  bytes: number;
};

export type MediaItem = {
  id: string;
  kind: "image" | "pdf";
  mime: string;
  bytes: number;
  width: number | null;
  height: number | null;
  pages: number | null;
  filename: string;
  sha256: string;
  workId: string | null;
  altNe: string;
  altEn: string;
  createdAt: string;
  derived: MediaVariant[];
  derivedBytes: number;
  usedAs: string[];
  /** The works that have this image as their cover (a shared image can have several). */
  coverOf: string[];
  /** The works whose PDF edition this is. */
  pdfOf: string[];
  /** For a work's PDF: whether readers may download it (FR-11). */
  downloadAllowed?: boolean;
};

/** One answer of the database holds at most this many rows (`max_rows`); a picture has several. */
const PAGE = 1000;

/** Every row of an ordered query, page by page; null when one page fails. */
async function everyRow<Row>(
  read: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>,
): Promise<Row[] | null> {
  const all: Row[] = [];
  for (;;) {
    const { data, error } = await read(all.length, all.length + PAGE - 1);
    if (error || !data) return null;
    all.push(...data);
    if (data.length < PAGE) return all;
  }
}

/** File location, name and owner of the given rows, page by page; null when one page fails. */
async function detailsOf(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  ids: string[],
) {
  const pages = await Promise.all(
    Array.from({ length: Math.ceil(ids.length / PAGE) }, (_, page) =>
      supabase.rpc("admin_media_details", {
        p_ids: ids.slice(page * PAGE, (page + 1) * PAGE),
      }),
    ),
  );
  if (pages.some((page) => page.error)) return null;
  return pages.flatMap((page) => page.data ?? []);
}

/** Every file of the library, newest first. Read once per request, however many panels ask. */
export const listMedia = cache(async (): Promise<MediaItem[]> => {
  const supabase = await createSupabaseServerClient();
  const rows = await everyRow((from, to) =>
    supabase
      .from("media")
      .select(
        "id, kind, role, mime, bytes, width, height, pages, alt_text_ne, alt_text_en, created_at",
      )
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  if (!rows) throw new Error("Could not load media");
  if (rows.length === 0) return [];

  const details = await detailsOf(
    supabase,
    rows.map((row) => row.id),
  );
  if (!details) throw new Error("Could not load media details");
  const detail = new Map(details.map((row) => [row.id, row]));

  const { data: works } = await supabase
    .from("works")
    .select("id, slug, cover_media_id, pdf_media_id, pdf_download_allowed")
    .or("cover_media_id.not.is.null,pdf_media_id.not.is.null");

  const items = new Map<string, MediaItem>();
  for (const row of rows) {
    if (row.role !== "original" || (row.kind !== "image" && row.kind !== "pdf")) continue;
    const d = detail.get(row.id);
    items.set(row.id, {
      id: row.id,
      kind: row.kind,
      mime: row.mime,
      bytes: row.bytes,
      width: row.width,
      height: row.height,
      pages: row.pages,
      filename: d?.filename ?? "",
      sha256: d?.sha256 ?? "",
      workId: d?.work_id ?? null,
      altNe: row.alt_text_ne ?? "",
      altEn: row.alt_text_en ?? "",
      createdAt: row.created_at,
      derived: [],
      derivedBytes: 0,
      usedAs: [],
      coverOf: [],
      pdfOf: [],
    });
  }
  for (const row of rows) {
    const originalId = detail.get(row.id)?.original_id;
    const item = originalId ? items.get(originalId) : undefined;
    if (!item) continue;
    item.derived.push({ id: row.id, width: row.width, height: row.height, bytes: row.bytes });
    item.derivedBytes += row.bytes;
  }
  for (const work of works ?? []) {
    const cover = work.cover_media_id ? items.get(work.cover_media_id) : undefined;
    if (cover) {
      cover.usedAs.push(`cover of ${work.slug}`);
      cover.coverOf.push(work.id);
    }
    const pdf = work.pdf_media_id ? items.get(work.pdf_media_id) : undefined;
    if (pdf) {
      pdf.usedAs.push(`PDF of ${work.slug}`);
      pdf.pdfOf.push(work.id);
      pdf.downloadAllowed = work.pdf_download_allowed;
    }
  }
  for (const item of items.values()) item.derived.sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return [...items.values()];
});

/**
 * FR-07: an image a figure of this work may show: an image of the work itself, or a shared
 * image (no work). The same rule as the database's publication check (media_usable_by).
 */
export type FigureImage = {
  id: string;
  filename: string;
  shared: boolean;
  altNe: string;
  altEn: string;
  /** Derived WebP copies, smallest first (what readers are served; never the original). */
  copies: { id: string; width: number; height: number }[];
};

/** An image's served copies, smallest first. */
export const copiesOf = (item: MediaItem) =>
  item.derived.flatMap((copy) =>
    copy.width && copy.height ? [{ id: copy.id, width: copy.width, height: copy.height }] : [],
  );

export async function listFigureImages(workId: string): Promise<FigureImage[]> {
  const items = await listMedia();
  return items
    .filter((item) => item.kind === "image" && (item.workId === workId || item.workId === null))
    .map((item) => ({
      id: item.id,
      filename: item.filename,
      shared: item.workId === null,
      altNe: item.altNe,
      altEn: item.altEn,
      copies: copiesOf(item),
    }));
}

/** What a work's own page shows of the library: its pictures to choose from, cover and PDF. */
export async function workMedia(workId: string) {
  const items = await listMedia();
  return {
    images: await listFigureImages(workId),
    coverId: items.find((item) => item.coverOf.includes(workId))?.id ?? null,
    pdf: items.find((item) => item.pdfOf.includes(workId)) ?? null,
  };
}

export type StorageUse = {
  buckets: { bucket: string; objects: number; bytes: number }[];
  used: number;
  budget: number;
};

export async function storageUse(): Promise<StorageUse | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("media_storage_usage");
  if (error || !data) return null;
  const buckets = data.map((row) => ({
    bucket: row.bucket,
    objects: Number(row.objects),
    bytes: Number(row.bytes),
  }));
  return {
    buckets,
    used: buckets.reduce((sum, row) => sum + row.bytes, 0),
    budget: storageBudget.maxBytes,
  };
}

export type Orphan = { name: string; bytes: number; createdAt: string | null };

/**
 * READ-ONLY report: objects in the private media bucket that no media row points to (left by
 * an interrupted upload whose clean-up also failed). They are never served: Storage serves only
 * derived files whose row is in public use. Nothing here deletes anything (owner decision).
 */
export async function listOrphans(): Promise<Orphan[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return null;
  try {
    const objects = [
      ...(await listObjects(token, "originals")),
      ...(await listObjects(token, "derived")),
    ];
    if (objects.length === 0) return [];
    const rows = await everyRow((from, to) =>
      supabase.from("media").select("id").order("id").range(from, to),
    );
    const details =
      rows &&
      (await detailsOf(
        supabase,
        rows.map((row) => row.id),
      ));
    if (!details) return null; // never a file "without a record" only because one was not read
    const known = new Set(details.map((row) => row.private_path));
    return objects.filter((object) => !known.has(object.name));
  } catch {
    return null;
  }
}
