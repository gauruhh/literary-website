import type { NextRequest } from "next/server";
import { isGuestKey, keepGuestKey } from "@/features/support/guest";

/** From the link in an email to the request: the key goes into a cookie and out of the address. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ locale: string }> },
) {
  const locale = (await params).locale === "en" ? "en" : "ne";
  const key = request.nextUrl.searchParams.get("key");
  if (isGuestKey(key)) await keepGuestKey(key);
  return new Response(null, {
    status: 303,
    headers: {
      Location: `/${locale}/help/request`,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
