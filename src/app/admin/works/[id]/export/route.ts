import { z } from "zod";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { parseLiteraryDoc } from "@/lib/content/doc/model";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildExportZip, type ExportText } from "@/features/publishing/export";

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

export async function GET(_request: Request, { params }: RouteContext<"/admin/works/[id]/export">) {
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
        "id, slug, kind, lang, status, published_at, published_version, title, published_doc, work_drafts(title, doc, version)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("work_sections")
      .select(
        "slug, position, status, deleted_at, published_at, title, published_doc, work_section_drafts(title, doc)",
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

  const zip = buildExportZip({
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
    })),
    exportedAt,
  });

  const date = exportedAt.toISOString().slice(0, 10).replaceAll("-", "");
  return new Response(zip as Uint8Array<ArrayBuffer>, {
    headers: {
      ...headers,
      "Content-Type": "application/zip",
      "Content-Length": String(zip.length),
      // The slug is lowercase Latin letters, digits and hyphens (database check), so it is safe.
      "Content-Disposition": `attachment; filename="${row.slug}-${date}.zip"`,
    },
  });
}
