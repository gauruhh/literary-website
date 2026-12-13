import { z } from "zod";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { docFigures, parseLiteraryDoc } from "@/lib/content/doc/model";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  buildExportEntries,
  buildExportZip,
  type ExportMedia,
  type ExportText,
} from "@/features/publishing/export";
import { EXT_BY_MIME } from "@/lib/media/route-helpers";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * The work's media for the export (M5): its originals, the page and style files of imported
 * manga, and shared images used as covers of the work, its parts or chapters, or in a figure
 * of any of its drafts or published texts (FR-07). Derived image widths and PDF copies are
 * left out (rebuilt from, or identical to, the originals).
 */
async function workMedia(
  supabase: Supabase,
  workId: string,
  figureIds: Set<string>,
): Promise<ExportMedia[] | null> {
  const [{ data: rows, error }, work, parts, sections] = await Promise.all([
    supabase.from("media").select("id, kind, role, mime, bytes").limit(5000),
    supabase.from("works").select("cover_media_id").eq("id", workId).maybeSingle(),
    supabase.from("work_parts").select("cover_media_id").eq("work_id", workId),
    supabase.from("work_sections").select("cover_media_id").eq("work_id", workId),
  ]);
  if (error || !rows) return null;
  if (rows.length === 0) return [];
  const { data: details, error: detailsError } = await supabase.rpc("admin_media_details", {
    p_ids: rows.map((row) => row.id),
  });
  if (detailsError || !details) return null;
  const detail = new Map(details.map((row) => [row.id, row]));
  const covers = new Set(
    [work.data, ...(parts.data ?? []), ...(sections.data ?? [])]
      .map((row) => row?.cover_media_id)
      .filter((id): id is string => Boolean(id)),
  );
  const media: ExportMedia[] = [];
  for (const row of rows) {
    const d = detail.get(row.id);
    const ext = EXT_BY_MIME[row.mime];
    if (!d || !ext) continue;
    const own = d.work_id === workId && (row.role === "original" || row.role === "page_tree");
    const shared =
      d.work_id === null &&
      row.role === "original" &&
      (covers.has(row.id) || figureIds.has(row.id));
    if (!own && !shared) continue;
    media.push({
      id: row.id,
      role: row.role,
      kind: row.kind,
      mime: row.mime,
      filename: d.filename,
      bytes: row.bytes,
      sha256: d.sha256,
      path: `media/${row.role === "original" ? "originals" : "derived"}/${row.id}.${ext}`,
    });
  }
  return media.sort((a, b) => a.path.localeCompare(b.path));
}

/*
 * Download of one work as a ZIP archive (Phase 3 M4). Admin only: the proxy gates /admin, and
 * this handler checks the aal2 administrator again; RLS returns drafts only to that session.
 * Never cached (no-store) and never indexed.
 */

const headers = {
  "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
};

/** The stored document as it is (lossless JSON) and, when valid, for the readable copy. */
function text(title: string | null, stored: unknown): ExportText {
  const parsed = parseLiteraryDoc(stored);
  return { title, doc: parsed.ok ? parsed.doc : null, stored };
}

export async function GET(request: Request, { params }: RouteContext<"/admin/works/[id]/export">) {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return new Response("Sign in again to export.", { status: 401, headers });
    }
    throw error;
  }
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404, headers });

  const supabase = await createSupabaseServerClient();
  const [work, chapters] = await Promise.all([
    supabase
      .from("works")
      .select(
        "id, slug, kind, lang, status, published_at, published_version, title, published_doc, translation_group, work_drafts(title, doc, version)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("work_sections")
      .select(
        "slug, position, status, deleted_at, published_at, title, published_doc, published_manga_doc, work_section_drafts(title, doc, manga_doc)",
      )
      .eq("work_id", id)
      .order("position", { ascending: true }),
  ]);
  if (work.error || chapters.error) {
    return new Response("The export could not be prepared.", { status: 500, headers });
  }
  if (!work.data || !work.data.work_drafts) {
    return new Response("Not found", { status: 404, headers });
  }
  const row = work.data;
  const drafts = row.work_drafts!;
  const exportedAt = new Date();
  const paged = row.kind === "manga" || row.kind === "illustrated";
  // Every image a figure points to, in the drafts and published texts of the work and chapters.
  const figureIds = new Set(
    [
      drafts.doc,
      row.published_doc,
      ...chapters.data.flatMap((chapter) => [
        chapter.work_section_drafts?.doc ?? null,
        chapter.published_doc,
      ]),
    ].flatMap((stored) => {
      const parsed = parseLiteraryDoc(stored);
      return parsed.ok ? docFigures(parsed.doc).map((figure) => figure.mediaId) : [];
    }),
  );
  const media = await workMedia(supabase, row.id, figureIds);
  if (media === null) {
    return new Response("The export could not be prepared.", { status: 500, headers });
  }
  const withMedia = new URL(request.url).searchParams.get("format") === "entries";
  // FR-19: the other works of its translation group (metadata only).
  const group = row.translation_group;
  const linked = group
    ? await supabase.from("works").select("id, slug, lang").eq("translation_group", group)
    : null;
  if (linked?.error) {
    return new Response("The export could not be prepared.", { status: 500, headers });
  }
  const translations = (linked?.data ?? [])
    .filter((work) => work.id !== row.id)
    .map((work) => ({
      id: work.id,
      slug: work.slug,
      lang: work.lang,
      role: work.id === group ? ("original" as const) : ("translation" as const),
    }));

  const input = {
    work: {
      id: row.id,
      slug: row.slug,
      kind: row.kind,
      lang: row.lang,
      status: row.status,
      publishedAt: row.published_at,
      draftVersion: drafts.version,
      publishedVersion: row.published_version,
    },
    draft: text(drafts.title, drafts.doc),
    published: row.published_doc !== null ? text(row.title, row.published_doc) : null,
    chapters: chapters.data.map((chapter) => ({
      slug: chapter.slug,
      position: chapter.position,
      status: chapter.status,
      inTrash: chapter.deleted_at !== null,
      publishedAt: chapter.published_at,
      draft: text(
        chapter.work_section_drafts?.title ?? null,
        chapter.work_section_drafts?.doc ?? null,
      ),
      published: chapter.published_doc !== null ? text(chapter.title, chapter.published_doc) : null,
      ...(paged
        ? {
            manga: {
              draft: chapter.work_section_drafts?.manga_doc ?? null,
              published: chapter.published_manga_doc,
            },
          }
        : {}),
    })),
    exportedAt,
    media,
    mediaIncluded: withMedia,
    translations,
  };
  const date = exportedAt.toISOString().slice(0, 10).replaceAll("-", "");
  const filename = `${row.slug}-${date}.zip`;

  // For "Export with media files": the text entries and the media list; the browser fetches
  // each file through the admin routes, checks its SHA-256 and writes the archive itself
  // (files can be larger than a server response may be).
  if (withMedia) {
    return Response.json(
      {
        filename,
        exportedAt: exportedAt.toISOString(),
        entries: buildExportEntries(input).map((entry) => ({
          name: entry.name,
          data: typeof entry.data === "string" ? entry.data : "",
        })),
        media,
      },
      { headers },
    );
  }

  const zip = buildExportZip(input);

  return new Response(zip as Uint8Array<ArrayBuffer>, {
    headers: {
      ...headers,
      "Content-Type": "application/zip",
      "Content-Length": String(zip.length),
      // The slug is lowercase Latin letters, digits and hyphens (database check), so it is safe.
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
