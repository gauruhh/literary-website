import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site";
import { CHOICE_COOKIE, CHOICE_SECONDS, CHOICES, type Choice } from "@/features/consent/choice";

/**
 * Keeps the reader's cookie choice. The page's script has set the same cookie already; it is set
 * again here because Safari shortens cookies written by a script to seven days, and because the
 * banner is a plain form until that script has loaded. Only this site's own pages may choose:
 * another site must not be able to agree in a reader's place. Nothing is stored or logged.
 */
export async function POST(request: Request): Promise<Response> {
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "")
    .split(",")[0]!
    .trim();
  const from = URL.parse(request.headers.get("origin") ?? "");
  if (!host || from?.host !== host) return new Response(null, { status: 403, headers });

  const sent = await request.formData().catch(() => null);
  const choice = CHOICES.find((known) => known === sent?.get("choice"));
  if (!choice) return new Response(null, { status: 400, headers });

  // A form sent before the page's script was ready goes back to the page it was on.
  const page = URL.parse(request.headers.get("referer") ?? "");
  // One slash only at the start: two would be the address of another site.
  const back = page?.host === host ? `${page.pathname.replace(/^\/+/, "/")}${page.search}` : "/";
  const answer = request.headers.get("accept")?.includes("text/html")
    ? new NextResponse(null, { status: 303, headers: { ...headers, Location: back } })
    : new NextResponse(null, { status: 204, headers });
  answer.cookies.set(CHOICE_COOKIE, choice satisfies Choice, {
    path: "/",
    maxAge: CHOICE_SECONDS,
    sameSite: "lax",
    secure: siteConfig.url.startsWith("https://"),
  });
  return answer;
}
