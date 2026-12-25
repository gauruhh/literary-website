import "server-only";
import { readPublicEnv } from "@/lib/env";

/*
 * Readers' pictures through the site's own address (P7-7 B, COMMENT-06). The stored file's name
 * contains the reader's account number, so pages never link to it: they name either "my own" or a
 * public comment, and the server looks the file up under RLS. The storage service's ETag passes
 * through, so an unchanged picture is not sent twice.
 */

const HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy": "default-src 'none'; sandbox",
};

export const noAvatar = () =>
  new Response(null, { status: 404, headers: { ...HEADERS, "Cache-Control": "no-store" } });

export async function avatarResponse(
  path: string,
  request: Request,
  cacheControl: string,
): Promise<Response> {
  const known = request.headers.get("if-none-match");
  const file = await fetch(
    `${readPublicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${path}`,
    {
      cache: "no-store",
      headers: known ? { "If-None-Match": known } : {},
    },
  ).catch(() => null);
  if (!file || (file.status !== 200 && file.status !== 304)) return noAvatar();
  const headers = new Headers({ ...HEADERS, "Cache-Control": cacheControl });
  const etag = file.headers.get("etag");
  if (etag) headers.set("ETag", etag);
  if (file.status === 304) return new Response(null, { status: 304, headers });
  headers.set("Content-Type", "image/webp"); // the only type the site stores (makeAvatar)
  return new Response(file.body, { headers });
}
