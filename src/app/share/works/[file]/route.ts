import { shareWork } from "@/features/share/queries";
import { CACHE_PUBLISHED, etagMatches } from "@/lib/media/http";
import { notFound } from "@/lib/media/route-helpers";
import { derivedPath, fetchObject } from "@/lib/media/storage-rest";
import { cardMark } from "@/lib/share/address";
import { workCard } from "@/lib/share/card";

/*
 * GET /share/works/<slug>.jpg: a public work's sharing card.
 *
 * Every request first asks what a visitor without a session may see (never the caller's own
 * session): an unpublished work answers 404 at once, and the artwork is read from Storage with
 * the visitor's rights again, so a cover that is no longer public is left out. `private,
 * no-cache` like the media it is made of: no shared cache keeps it.
 *
 * The last few drawings are kept in memory, by what is drawn on them, so repeated requests do
 * not draw again. They are only ever handed out after the checks above.
 */
const KEPT = 24;
const drawn = new Map<string, Buffer>();

async function artwork(id: string): Promise<Buffer | null> {
  const response = await fetchObject(null, derivedPath(id, "webp"), { ifNoneMatch: null }).catch(
    () => null,
  );
  if (!response?.ok) {
    await response?.body?.cancel();
    return null;
  }
  return Buffer.from(await response.arrayBuffer());
}

export async function GET(request: Request, context: RouteContext<"/share/works/[file]">) {
  const slug = /^(.+)\.jpg$/.exec((await context.params).file)?.[1];
  const work = slug ? await shareWork(decode(slug)).catch(() => null) : null;
  if (!work) return notFound();

  const art = work.coverId ? await artwork(work.coverId) : null;
  const mark = cardMark(work.title, art ? work.coverId : null);
  const headers = {
    "Content-Type": "image/jpeg",
    "Cache-Control": CACHE_PUBLISHED,
    ETag: `"${mark}"`,
    "X-Content-Type-Options": "nosniff",
  };
  if (etagMatches(request.headers.get("if-none-match"), headers.ETag)) {
    return new Response(null, { status: 304, headers });
  }
  let card = drawn.get(mark);
  if (!card) {
    card = await workCard({ title: work.title, art }).catch(() => workCard({ title: work.title }));
    if (drawn.size >= KEPT) drawn.delete(drawn.keys().next().value!);
    drawn.set(mark, card);
  }
  return new Response(new Uint8Array(card), { headers });
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}
