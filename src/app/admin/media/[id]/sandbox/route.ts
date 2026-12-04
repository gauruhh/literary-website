import type { NextRequest } from "next/server";
import { checkAdminSession } from "@/lib/auth/session";
import { CACHE_NONE } from "@/lib/media/http";
import { notFound, requestSession, UUID } from "@/lib/media/route-helpers";
import { fetchObject } from "@/lib/media/storage-rest";

/*
 * GET /admin/media/<id>/sandbox: an HTML or SVG manga ORIGINAL, for the aal2 administrator's
 * side-by-side comparison only (plan 2.2 step 8, owner decision D4). The policy turns the
 * response into a sandbox with an opaque origin: its own scripts may run (to show the comic as
 * its author made it), but it has no cookies, storage or session, cannot reach the network or
 * our APIs, cannot navigate the admin page and can be framed only by our own pages.
 * Readers never see it. Everyone else gets 404.
 */
export const SANDBOX_POLICY = [
  "sandbox allow-scripts",
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data:",
  "font-src 'self'",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
].join("; ");

const TYPES: Record<string, string> = {
  "text/html": "text/html; charset=utf-8",
  "image/svg+xml": "image/svg+xml",
};

export async function GET(
  request: NextRequest,
  context: RouteContext<"/admin/media/[id]/sandbox">,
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
  const type = row ? TYPES[row.mime] : undefined;
  if (
    !detail ||
    !row ||
    !type ||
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
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": type,
      "Content-Security-Policy": SANDBOX_POLICY,
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
      "Referrer-Policy": "no-referrer",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Cache-Control": CACHE_NONE,
      "Content-Disposition": "inline",
    },
  });
}
