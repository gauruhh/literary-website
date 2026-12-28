import type { NextRequest } from "next/server";
import { openPicture } from "@/features/support/files";
import { guestKey } from "@/features/support/guest";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
};

/**
 * One picture of a help request, for the reader or guest who sent it and for the administrator.
 * The database decides for every request; everybody else gets the same 404 as for no picture.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const missing = new Response(null, { status: 404, headers });
  if (!/^[0-9a-f-]{36}$/.test(id) || !hasSupabaseEnv()) return missing;
  const client = await createSupabaseServerClient({ bySite: true });
  const picture = (await openPicture(client, id)) ?? (await asGuest(id));
  if (!picture) return missing;
  return new Response(picture, { headers: { ...headers, "Content-Type": "image/webp" } });

  async function asGuest(picture: string) {
    const key = await guestKey();
    return key ? openPicture(client, picture, key) : null;
  }
}
