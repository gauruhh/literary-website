import { z } from "zod";
import { avatarResponse, noAvatar } from "@/lib/media/avatar-response";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The picture of the person who wrote a comment (P7-7 B, COMMENT-01 to 06), named by the comment
 * and never by the account. The database decides: `anon` sees public comments of public works; for
 * a protected work the lookup runs again with the reader's own session. A comment this reader may
 * not see, one without a picture and one that does not exist all give the same answer.
 *
 * Kept by the browser for a minute, then checked again: a comment page asks for each picture once.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/avatar/[comment]">) {
  const id = z.uuid().safeParse((await params).comment);
  if (!id.success || !hasSupabaseEnv()) return noAvatar();
  for (const client of [createSupabasePublicClient(), await createSupabaseServerClient()]) {
    const { data } = await client
      .from("comments")
      .select("profiles!comments_user_id_fkey(avatar_path)")
      .eq("id", id.data)
      .eq("status", "approved")
      .maybeSingle();
    if (!data) continue;
    const path = data.profiles?.avatar_path;
    return path
      ? avatarResponse(path, request, "private, max-age=60, must-revalidate")
      : noAvatar();
  }
  return noAvatar();
}
