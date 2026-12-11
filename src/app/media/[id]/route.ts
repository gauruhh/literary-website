import type { NextRequest } from "next/server";
import { z } from "zod";
import {
  baseMediaHeaders,
  CACHE_NONE,
  CACHE_PUBLISHED,
  contentDisposition,
  etagMatches,
  normaliseEtag,
  parseRange,
} from "@/lib/media/http";
import { EXT_BY_MIME, notFound, requestSession, UUID } from "@/lib/media/route-helpers";
import { derivedPath, fetchObject } from "@/lib/media/storage-rest";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/*
 * GET /media/<id>: a derived media file (Phase 3 M5 checkpoint 2; owner decisions 2026-12-04).
 *
 * Every request, including conditional and Range requests, is authorised twice before any
 * byte or 304 is sent:
 *   1. the media row must be visible to this visitor under RLS (a derived file in use by
 *      something public; the aal2 administrator also sees unpublished files, for previews);
 *   2. Storage reads the object with the same visitor's rights (storage RLS, same rule).
 * Unpublishing, Trash or deletion therefore take effect on the very next request.
 *
 * Caching: `private, no-cache` and an ETag (Storage's content fingerprint). Browsers may keep
 * a copy but must ask again each time; shared caches never store it. Originals are never served
 * here, not even to the administrator. Manga page files (validated JSON, role page_tree) are
 * served the same way: to visitors only while a published, public chapter lists them.
 *
 * Downloads (FR-11): `?download=<work id>` sends a PDF as an attachment only when that public
 * work's served PDF is this file and the work allows downloads (work_served_media, migration
 * 12); otherwise 404. Without it a PDF is sent inline, for the reader's own viewer.
 */
const downloadParam = z.uuid();

/** Whether `workId` is public, serves `mediaId` as its PDF and allows downloads. */
async function downloadAllowed(
  supabase: Awaited<ReturnType<typeof requestSession>>["supabase"],
  workId: string,
  mediaId: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("work_served_media", { p_work_id: workId });
  if (error || !data) return false;
  return data.some((row) => row.slot === "pdf" && row.id === mediaId && row.download === true);
}
/**
 * C7: whether a visitor without a session may load this file. A file that only a signed-in
 * reader with access (a protected work's PDF or pages) or the administrator may load is sent
 * with `private, no-store`, so browsers never keep a copy. Any error counts as "no".
 */
async function visibleToVisitors(mediaId: string): Promise<boolean> {
  const { data, error } = await createSupabasePublicClient()
    .from("media")
    .select("id")
    .eq("id", mediaId)
    .maybeSingle();
  return !error && data !== null;
}

export async function GET(request: NextRequest, context: RouteContext<"/media/[id]">) {
  const { id } = await context.params;
  if (!UUID.test(id)) return notFound();

  const { supabase, token } = await requestSession();
  const { data: row } = await supabase
    .from("media")
    .select("id, kind, role, mime, bytes")
    .eq("id", id)
    .maybeSingle();
  const ext = row ? EXT_BY_MIME[row.mime] : undefined;
  const servable =
    (row?.role === "variant" && (row.kind === "image" || row.kind === "pdf")) ||
    (row?.role === "page_tree" && row.kind === "page_tree" && row.mime === "application/json");
  if (!row || !ext || !servable) return notFound();

  const isPdf = row.mime === "application/pdf";
  const download = request.nextUrl.searchParams.get("download");
  if (download !== null) {
    const workId = downloadParam.safeParse(download);
    if (!isPdf || !workId.success || !(await downloadAllowed(supabase, workId.data, row.id))) {
      return notFound();
    }
  }
  const cacheControl = token && !(await visibleToVisitors(row.id)) ? CACHE_NONE : CACHE_PUBLISHED;
  const decision = isPdf
    ? parseRange(request.headers.get("range"), row.bytes)
    : { kind: "full" as const };
  const headers: Record<string, string> = {
    ...baseMediaHeaders(row.mime),
    "Cache-Control": cacheControl,
    "Content-Disposition": contentDisposition(
      download !== null ? "attachment" : "inline",
      `${row.id}.${ext}`,
      ext,
    ),
    "Accept-Ranges": isPdf ? "bytes" : "none",
  };
  if (decision.kind === "unsatisfiable") {
    // Only reached after the row check above: the size is told only to those who may read it.
    return new Response(null, {
      status: 416,
      headers: { ...headers, "Cache-Control": CACHE_NONE, "Content-Range": `bytes */${row.bytes}` },
    });
  }

  const ifNoneMatch = request.headers.get("if-none-match");
  let upstream: Response;
  try {
    upstream = await fetchObject(token, derivedPath(row.id, ext), {
      range: decision.kind === "partial" ? decision.range : undefined,
      ifNoneMatch,
      signal: request.signal,
    });
  } catch {
    return new Response("Storage unavailable", {
      status: 502,
      headers: { "Cache-Control": CACHE_NONE },
    });
  }

  const etag = normaliseEtag(upstream.headers.get("etag"));
  if (etag) headers.ETag = etag;
  // Storage answered 304 itself (after its own RLS check), or the tag matches the client's.
  if (upstream.status === 304 || (upstream.ok && etagMatches(ifNoneMatch, etag))) {
    await upstream.body?.cancel();
    // A 304 repeats the validators and caching rules, not the body's type or name.
    const notModified = { ...headers };
    delete notModified["Content-Type"];
    delete notModified["Content-Disposition"];
    return new Response(null, { status: 304, headers: notModified });
  }
  if (upstream.status !== 200 && upstream.status !== 206) {
    await upstream.body?.cancel();
    if (upstream.status >= 500) {
      return new Response("Storage unavailable", {
        status: 502,
        headers: { "Cache-Control": CACHE_NONE },
      });
    }
    return notFound(); // Storage refused (400/401/403/404): not servable to this visitor
  }

  const length = upstream.headers.get("content-length");
  if (length) headers["Content-Length"] = length;
  if (upstream.status === 206) {
    const range = upstream.headers.get("content-range");
    if (range) headers["Content-Range"] = range;
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
