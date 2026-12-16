import "server-only";
import type { CardArt } from "@/components/literary/CardArtwork";
import type { PublicationSummary } from "@/lib/content/types";
import { getWorkMedia, type WorkMedia } from "@/features/reading/queries";

/*
 * Cover artwork on cards (Phase 7 P7-4, owner item 7). No migration: it reuses the narrow
 * `work_served_media` lookup (migration 12, narrowed for C7 in migration 14) through the work
 * page's own cached reader (`getWorkMedia`, tag `work:<id>`, expired by every publish,
 * unpublish, Trash and cover change), and the images are served by `/media/<id>`, which checks
 * the visitor's rights on every request. Only derived WebP copies of a listed work's cover are
 * returned; never originals, paths, file names or signed URLs.
 *
 * A protected work's card never shows artwork (C7: only its public catalogue fields), so it is
 * not even looked up. Any failure shows the typographic cover instead and is not cached.
 */
export function cardArtFrom(cover: WorkMedia["cover"]): CardArt | undefined {
  if (cover.length === 0) return undefined;
  // Smallest first: the first copy at least 640 px wide (else the largest) is the fallback src.
  const main = cover.find((copy) => copy.w >= 640) ?? cover[cover.length - 1]!;
  return {
    src: `/media/${main.id}`,
    width: main.w,
    height: main.h,
    srcSet: cover.map((copy) => `/media/${copy.id} ${copy.w}w`).join(", "),
  };
}

export async function cardArt(work: PublicationSummary): Promise<CardArt | undefined> {
  if (work.isProtected || work.isPlaceholder) return undefined;
  try {
    return cardArtFrom((await getWorkMedia(work.id)).cover);
  } catch {
    return undefined;
  }
}

/** Cover artwork for several cards, by work id (looked up in parallel, each cached per work). */
export async function cardArts(
  works: readonly PublicationSummary[],
): Promise<Map<string, CardArt>> {
  const entries = await Promise.all(
    works.map(async (work) => [work.id, await cardArt(work)] as const),
  );
  return new Map(entries.filter((entry): entry is readonly [string, CardArt] => Boolean(entry[1])));
}
