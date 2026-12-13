import { recordBeacon } from "@/features/analytics/intake";

/*
 * Phase 6 analytics intake (`/v`). Same origin only; always answers 204 with no body and no
 * cookie of its own, whatever happened, so a caller learns nothing (src/features/analytics/
 * intake.ts). Nothing about the request is logged, errors included.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    await recordBeacon(request);
  } catch {
    // Deliberately silent: an error must not reveal or log anything about the visitor.
  }
  return new Response(null, {
    status: 204,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}
