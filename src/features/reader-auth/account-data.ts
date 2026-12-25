import "server-only";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The signed-in reader, for the pages of their account: name and picture, read with their own
 * session. Anyone else is sent to sign in. The picture comes through the site's own address, so
 * no page carries the reader's account number.
 */
export async function requireReader(locale: string) {
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  if (!viewer || viewer.isAdmin) redirect(`/${locale}/account/sign-in`);
  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, avatar_path")
    .eq("id", viewer.userId)
    .maybeSingle();
  return {
    supabase,
    userId: viewer.userId,
    displayName: profile?.display_name ?? "",
    hasAvatar: profile?.avatar_path != null,
  };
}

export type Reader = Awaited<ReturnType<typeof requireReader>>;
