import type { NextRequest } from "next/server";
import { fact, findNotice, markRead } from "@/features/notifications/data";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * From a notice about a policy to its new version, which is a page for everyone and cannot mark
 * anything as read. The reader's own notices only; the address goes to pages of this site only.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ locale: string; id: string }> },
) {
  const { locale: asked, id } = await params;
  const locale = asked === "en" ? "en" : "ne";
  let to = `/${locale}/account/notifications`;
  if (hasSupabaseEnv()) {
    const supabase = await createSupabaseServerClient();
    const row = await findNotice(supabase, (one) => one.id === id && one.kind === "policy");
    const version = row ? fact(row, "version") : null;
    if (row && version && /^\d{1,3}\.\d{1,3}$/.test(version)) {
      await markRead(supabase, [row]);
      const name = fact(row, "policy") === "privacy" ? "privacy" : "terms";
      to = `/${locale}/${name}/versions/${version}`;
    }
  }
  return new Response(null, {
    status: 303,
    headers: { Location: to, "Cache-Control": "private, no-store" },
  });
}
