import { NextResponse, type NextRequest } from "next/server";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Self-service data export (Phase 5 C2, FR-13, NFR-08): everything the site stores about the
 * signed-in reader, as JSON. Read with the reader's own session: RLS returns only their rows,
 * and the column grants keep out what readers may not see (who moderated a comment). Private,
 * never cached, never indexed, and downloaded as a file.
 */
const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-cache, no-store, max-age=0, must-revalidate",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

/** The notices of the last 90 days, with what they say but not the reply's text. */
async function everyNotice(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  const all = [];
  let before: string | undefined;
  for (let page = 0; page < 100; page++) {
    const { data } = await supabase.rpc("my_notifications", { p_before: before, p_limit: 50 });
    all.push(...(data ?? []));
    if (!data || data.length < 50) break;
    before = data.at(-1)!.id;
  }
  return all.map(({ kind, created_at, unread, detail, comment_id }) => ({
    kind,
    created_at,
    unread,
    detail,
    comment_id,
  }));
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale } = await params;
  const signIn = `/${locale === "en" ? "en" : "ne"}/account/sign-in`;
  if (!hasSupabaseEnv()) return new NextResponse(null, { status: 404, headers: PRIVATE_HEADERS });

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const viewer = claims ? viewerFromClaims(claims.claims) : null;
  if (!viewer || viewer.isAdmin) {
    // Relative, so the browser stays on the host it used (see /auth/confirm).
    return new NextResponse(null, {
      status: 303,
      headers: { ...PRIVATE_HEADERS, Location: signIn },
    });
  }
  const id = viewer.userId;

  const [user, profile, settings, comments, reactions, reports, grants] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("profiles")
      .select("display_name, avatar_path, created_at")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("profile_settings")
      .select("preferred_locale, preferred_theme, updated_at")
      .eq("user_id", id)
      .maybeSingle(),
    supabase
      .from("comments")
      .select(
        "id, work_id, section_id, parent_id, body, status, created_at, edited_at, moderated_at",
      )
      .eq("user_id", id)
      .order("created_at"),
    supabase
      .from("reactions")
      .select("work_id, kind, created_at")
      .eq("user_id", id)
      .order("created_at"),
    supabase
      .from("comment_reports")
      .select("comment_id, reason, created_at")
      .eq("reporter_id", id)
      .order("created_at"),
    // C7: the protected works this reader unlocked (title, address, date); never keys or hashes.
    supabase.rpc("my_work_grants"),
  ]);
  // Later migrations (21, 22, 24, 25): what is not there yet is left out, never invented.
  const [reply, notices, acceptances, decisions, appeals, support] = await Promise.all([
    supabase.from("profile_settings").select("reply_emails").eq("user_id", id).maybeSingle(),
    everyNotice(supabase),
    supabase.from("terms_acceptances").select("version, accepted_at").order("accepted_at"),
    supabase
      .from("account_decisions")
      .select("id, level, category, reason, made_at, ends_at, over_at, over_how")
      .order("made_at"),
    supabase
      .from("appeals")
      .select("decision_id, body, created_at, outcome, answer, answered_at")
      .order("created_at"),
    supabase.rpc("support_mine", { p_full: true }),
  ]);
  const failed = [user, profile, settings, comments, reactions, reports, grants].some(
    (part) => part.error,
  );
  if (failed || !user.data.user) {
    return NextResponse.json({ error: "export_failed" }, { status: 500, headers: PRIVATE_HEADERS });
  }

  const body = {
    format: "reader-account-export",
    version: 1,
    exported_at: new Date().toISOString(),
    account: {
      id,
      email: user.data.user.email ?? null,
      created_at: user.data.user.created_at,
      email_confirmed_at: user.data.user.email_confirmed_at ?? null,
    },
    profile: profile.data,
    settings: settings.data,
    comments: comments.data,
    reactions: reactions.data,
    reports: reports.data,
    protected_work_access: (grants.data ?? []).map((grant) => ({
      work_id: grant.work_id,
      slug: grant.slug,
      title: grant.title,
      granted_at: grant.granted_at,
      current: grant.current,
    })),
    reply_emails: reply.data?.reply_emails ?? null,
    notifications: notices,
    terms_acceptances: acceptances.data ?? [],
    account_decisions: decisions.data ?? [],
    appeals: appeals.data ?? [],
    support_requests: support.data ?? [],
  };
  return new NextResponse(`${JSON.stringify(body, null, 2)}\n`, {
    status: 200,
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="account-export.json"',
    },
  });
}
