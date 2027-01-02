import "server-only";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The signed-in reader, for the pages of their account: name and picture, read with their own
 * session; null for anyone else, whom the page sends to sign in. The picture comes through the site's own address, so
 * no page carries the reader's account number.
 */
export async function accountReader() {
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  if (!viewer || viewer.isAdmin) return null;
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

/**
 * What the account has to tell its reader (migrations 21, 22, 24 and 31): unread notices, Terms that
 * wait to be accepted, a restriction that applies now, an age that is still to be declared. Before
 * those migrations: nothing.
 */
export async function readerState(supabase: Reader["supabase"]) {
  const { data } = await supabase.rpc("reader_state").maybeSingle();
  return {
    available: data !== null,
    unread: data?.unread ?? 0,
    terms: data?.terms ?? null,
    restriction: data?.restriction ?? 0,
    age: data?.age ?? false,
  };
}

export type Reader = NonNullable<Awaited<ReturnType<typeof accountReader>>>;
