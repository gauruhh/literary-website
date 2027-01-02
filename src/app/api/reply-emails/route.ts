import type { NextRequest } from "next/server";
import { stopReplyEmails } from "@/features/notifications/stop";

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

/** "Unsubscribe" pressed in an email program (RFC 8058): one POST, no page, no sign-in. */
export async function POST(request: NextRequest) {
  const stopped = await stopReplyEmails(request.nextUrl.searchParams.get("stop"));
  return new Response(null, { status: stopped ? 200 : 404, headers });
}
