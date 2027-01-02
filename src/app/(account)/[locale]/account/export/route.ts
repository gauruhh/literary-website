import { getTranslations } from "next-intl/server";
import { NextResponse, type NextRequest } from "next/server";
import { accountFiles, collectAccount } from "@/features/reader-auth/export";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { streamZip } from "@/lib/zip";

/**
 * Self-service copy of the signed-in reader's personal information (Phase 5 C2, FR-13, NFR-08),
 * as a ZIP file with their records, their pictures and what is not included. Private, never
 * cached, never indexed, and downloaded as a file.
 */
const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-cache, no-store, max-age=0, must-revalidate",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ locale: string }> },
) {
  const locale = (await params).locale === "en" ? "en" : "ne";
  if (!hasSupabaseEnv()) return new NextResponse(null, { status: 404, headers: PRIVATE_HEADERS });

  const supabase = await createSupabaseServerClient({ bySite: true });
  const { data: claims } = await supabase.auth.getClaims();
  const viewer = claims ? viewerFromClaims(claims.claims) : null;
  if (!viewer || viewer.isAdmin) {
    // Relative, so the browser stays on the host it used (see /auth/confirm).
    return new NextResponse(null, {
      status: 303,
      headers: { ...PRIVATE_HEADERS, Location: `/${locale}/account/sign-in` },
    });
  }
  const { data: user } = await supabase.auth.getUser();
  const copy = user.user?.id === viewer.userId ? await collectAccount(supabase, user.user) : null;
  if (!copy) {
    return NextResponse.json({ error: "export_failed" }, { status: 500, headers: PRIVATE_HEADERS });
  }
  const words = await getTranslations({ locale, namespace: "Export" });
  const now = new Date();
  // Sent as it is made: a file with many pictures is never in memory as a whole.
  const parts = streamZip(accountFiles(supabase, copy, words, locale, now), now);
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await parts.next();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    async cancel() {
      await parts.return(undefined);
    },
  });
  return new NextResponse(body, {
    status: 200,
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="gauruh-my-data.zip"',
    },
  });
}
