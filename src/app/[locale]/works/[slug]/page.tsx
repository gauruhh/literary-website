import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProtectedLanding } from "@/features/access/ProtectedLanding";
import {
  getCollectionNeighbours,
  getPublishedWork,
  getWorkListing,
  loadWorkMedia,
} from "@/features/reading/queries";
import { WorkView } from "@/features/reading/WorkView";
import { shareMetadata } from "@/features/share/queries";
import { pageAlternates } from "@/lib/seo/metadata";

/*
 * Public reading page of a work (Phase 3 M4: minimal, current design; the full reading
 * experience is Phase 4). Only what RLS shows `anon` exists here, read from the published
 * snapshot, so draft edits never appear before republishing.
 *
 * Rendered per request from cached data (`instant = false` opts the route out of
 * instant-navigation validation). An unknown or unpublished address is answered with a real
 * 404 by the proxy (src/lib/reading/public-address.ts, OI-26); the `notFound()` here remains
 * the safety net when that check cannot answer.
 */
export const instant = false;

type Props = PageProps<"/[locale]/works/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  // C7: a protected work's row is not readable here; its catalogue entry gives the metadata
  // (title and the author's own description only, never its text).
  const work = (await getPublishedWork(slug)) ?? (await getWorkListing(slug));
  if (!work) return {};
  // The author's own excerpt or subtitle; otherwise the site description from the layout.
  const description = work.excerpt?.trim() || work.subtitle?.trim() || undefined;
  return {
    title: work.title,
    description,
    alternates: pageAlternates(locale, `/works/${work.slug}`),
    openGraph: await shareMetadata({
      locale,
      type: "article",
      title: work.title,
      description,
      path: `/works/${work.slug}`,
      publishedTime: work.publishedAt,
      work: work.slug,
    }),
  };
}

export default async function WorkPage({ params }: Props) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const work = await getPublishedWork(slug);
  if (!work) {
    // C7: a protected work is listed but its row is not readable as a visitor: its public
    // landing page shows only the approved catalogue information.
    const listing = await getWorkListing(slug);
    if (listing?.accessLevel !== "protected") notFound();
    return (
      <ProtectedLanding listing={listing} media={await loadWorkMedia(listing.id)} locale={locale} />
    );
  }

  // A failed read only hides the collection links; the work itself still shows.
  const collections = await getCollectionNeighbours(work.id).catch(() => []);
  const media = await loadWorkMedia(work.id);
  return (
    <WorkView
      work={work}
      media={media}
      collections={collections}
      locale={locale}
      basePath="/works"
      perRequest={false}
    />
  );
}
