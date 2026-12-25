import { avatarResponse, noAvatar } from "@/lib/media/avatar-response";
import { hasSupabaseEnv } from "@/lib/env";
import { getViewer } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** The signed-in reader's own picture, for the header and their account. Private, checked again
 *  on every view, so a new or removed picture shows at once. */
export async function GET(request: Request) {
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  if (!viewer || viewer.isAdmin) return noAvatar();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", viewer.userId)
    .maybeSingle();
  if (!data?.avatar_path) return noAvatar();
  return avatarResponse(data.avatar_path, request, "private, no-cache");
}
