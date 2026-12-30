import { NextResponse, type NextRequest } from "next/server";
import { ageQuestion, termsOffer } from "@/features/terms/data";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const headers = {
  "Cache-Control": "private, no-cache, no-store, max-age=0, must-revalidate",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};

/** What the signed-in reader is asked first, in words for the pop-up: their age, then updated Terms; 204: nothing. */
export async function GET(request: NextRequest) {
  const none = new NextResponse(null, { status: 204, headers });
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  if (!viewer || viewer.isAdmin) return none;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("reader_state").maybeSingle();
  const locale = request.nextUrl.searchParams.get("locale") === "en" ? "en" : "ne";
  if (data?.age) return NextResponse.json(await ageQuestion(locale), { headers });
  if (!data?.terms) return none;
  const offer = await termsOffer(locale, data.terms);
  return offer ? NextResponse.json(offer, { headers }) : none;
}
