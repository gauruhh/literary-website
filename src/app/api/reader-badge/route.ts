import { NextResponse } from "next/server";
import { readerState } from "@/features/reader-auth/account-data";
import { OWN_AVATAR } from "@/features/reader-auth/avatar-address";
import { initialOf } from "@/features/reader-auth/initial";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The signed-in reader's header badge (Phase 7 P7-3): the address of their own picture, if they
 * have one (this site's, without their account number: P7-7 B), and the first letter of their display name, whether
 * something is unread and whether updated Terms are waiting; nothing else. The header is the same cached HTML for
 * everyone, so the account link asks for this in the browser, and only when a session cookie
 * exists. Read with the reader's own session under RLS; private and never cached. Visitors and
 * administrators get 204 (the outline icon stays).
 */
const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-cache, no-store, max-age=0, must-revalidate",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET() {
  const none = () => new NextResponse(null, { status: 204, headers: PRIVATE_HEADERS });
  if (!hasSupabaseEnv()) return none();

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const viewer = claims ? viewerFromClaims(claims.claims) : null;
  if (!viewer || viewer.isAdmin) return none();

  const [{ data: profile }, state] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, avatar_path")
      .eq("id", viewer.userId)
      .maybeSingle(),
    readerState(supabase),
  ]);
  if (!profile) return none();
  const avatarUrl = profile.avatar_path ? OWN_AVATAR : null;
  return NextResponse.json(
    {
      initial: initialOf(profile.display_name),
      avatarUrl,
      unread: state.unread > 0,
      // Either question of /account/terms: the age or updated Terms.
      terms: state.age || state.terms !== null,
    },
    { headers: PRIVATE_HEADERS },
  );
}
