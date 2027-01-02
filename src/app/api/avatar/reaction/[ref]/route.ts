import { z } from "zod";
import { avatarResponse, noAvatar } from "@/lib/media/avatar-response";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The picture of a reader who reacted (owner, 2026-12-27), named by the reaction and never by the
 * account. The database decides at every request (migration 20): signed in, and may read the
 * work. No access, no picture and no such reaction all give the same answer.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/avatar/reaction/[ref]">,
) {
  const ref = z.uuid().safeParse((await params).ref);
  if (!ref.success || !hasSupabaseEnv()) return noAvatar();
  const supabase = await createSupabaseServerClient();
  const { data: path } = await supabase.rpc("reaction_picture", { p_ref: ref.data });
  return path ? avatarResponse(path, request, "private, max-age=60, must-revalidate") : noAvatar();
}
