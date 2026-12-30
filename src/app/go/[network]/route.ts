import { NextResponse, type NextRequest } from "next/server";
import { isSocialKey } from "@/config/site";
import { destinationOf } from "@/features/elsewhere/destinations";
import { readerState } from "@/features/reader-auth/account-data";
import { verifiedUser } from "@/lib/auth/session";

/**
 * /go/facebook, /go/x, /go/whatsapp, /go/instagram: the only way to the author's pages elsewhere
 * (owner, 2026-12-28). Supabase confirms the session for every single request; only then is the
 * address said, in a redirect that nobody may keep. Everyone else is sent to this site's own
 * sign-in prompt. The network is one of four fixed names, and nothing in the request can choose
 * an address: `lang` only picks the language of the prompt.
 */
const HEADERS = {
  "Cache-Control": "private, no-cache, no-store, max-age=0, must-revalidate",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  Vary: "Cookie",
};

export async function GET(request: NextRequest, { params }: RouteContext<"/go/[network]">) {
  const { network } = await params;
  if (!isSocialKey(network)) return new NextResponse(null, { status: 404, headers: HEADERS });

  // Only a page being opened. The router's own request in the background, or a frame or picture
  // on another site, gets nothing; the router then opens the address as a page.
  const purpose = request.headers.get("sec-fetch-dest");
  if (purpose !== null && purpose !== "document") {
    return new NextResponse(null, { status: 204, headers: HEADERS });
  }

  const lang = request.nextUrl.searchParams.get("lang") === "en" ? "en" : "ne";
  const user = await verifiedUser();
  // An account that has not declared its age is asked for that first (migration 31).
  const waits = user !== null && (await readerState(user.supabase)).age;
  const destination = user && !waits ? destinationOf(network) : null;
  // Relative, so the browser stays on the host it used (as in /auth/confirm).
  const Location = destination ?? (waits ? `/${lang}/account/terms` : `/${lang}/go/${network}`);
  return new NextResponse(null, { status: 303, headers: { ...HEADERS, Location } });
}
