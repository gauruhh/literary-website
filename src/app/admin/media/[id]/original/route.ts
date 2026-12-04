import type { NextRequest } from "next/server";
import { checkAdminSession } from "@/lib/auth/session";
import { CACHE_NONE, contentDisposition } from "@/lib/media/http";
import { EXT_BY_MIME, notFound, requestSession, UUID } from "@/lib/media/route-helpers";
import { fetchObject } from "@/lib/media/storage-rest";

/*
 * GET /admin/media/<id>/original: the unchanged original, for the aal2 administrator only
 * (Phase 3 M5 checkpoint 2, review R2). Always a download (`attachment`, never shown inline),
 * never stored by any cache (`private, no-store`), the type never guessed (`nosniff`), and
 * nothing in it may run (sandbox CSP). The stored file name is sent only in encoded form.
 * Readers, visitors and administrators without MFA get 404.
 */
export async function GET(
  request: NextRequest,
  context: RouteContext<"/admin/media/[id]/original">,
) {
  const { id } = await context.params;
  if (!UUID.test(id)) return notFound();
  const admin = await checkAdminSession();
  if (!admin.ok) return notFound();

  const { supabase, token } = await requestSession();
  const [{ data: details }, { data: row }] = await Promise.all([
    supabase.rpc("admin_media_details", { p_ids: [id] }),
    supabase.from("media").select("mime, role").eq("id", id).maybeSingle(),
  ]);
  const detail = details?.[0];
  const ext = row ? EXT_BY_MIME[row.mime] : undefined;
  if (
    !detail ||
    !row ||
    !ext ||
    row.role !== "original" ||
    !detail.private_path.startsWith("originals/")
  ) {
    return notFound();
  }

  let upstream: Response;
  try {
    upstream = await fetchObject(token, detail.private_path, { signal: request.signal });
  } catch {
    return new Response("Storage unavailable", {
      status: 502,
      headers: { "Cache-Control": CACHE_NONE },
    });
  }
  if (upstream.status !== 200) {
    await upstream.body?.cancel();
    return notFound();
  }
  const headers: Record<string, string> = {
    "Content-Type": row.mime,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cache-Control": CACHE_NONE,
    "Content-Disposition": contentDisposition("attachment", detail.filename ?? "", ext),
  };
  const length = upstream.headers.get("content-length");
  if (length) headers["Content-Length"] = length;
  return new Response(upstream.body, { status: 200, headers });
}
