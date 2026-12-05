import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CACHE_NONE } from "./http";

/** The file extension of a stored media type (migration 10b, private.media_ext). */
export const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "application/pdf": "pdf",
  // Manga originals: only ever sent as downloads or into the admin sandbox, never as /media/.
  "text/html": "html",
  "image/svg+xml": "svg",
  // Manga page trees and stylesheets (validated JSON, rendered only by our reader).
  "application/json": "json",
};

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The same answer for "does not exist", "not published" and "not allowed". */
export function notFound(): Response {
  return new Response("Not found", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": CACHE_NONE,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * The request's Supabase client and, only when the session's JWT verifies (getClaims), its
 * access token for Storage. Storage verifies the token again itself.
 */
export async function requestSession() {
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  let token: string | null = null;
  if (claims) {
    const { data } = await supabase.auth.getSession();
    token = data.session?.access_token ?? null;
  }
  return { supabase, token };
}
