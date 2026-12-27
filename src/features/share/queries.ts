import "server-only";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { siteConfig } from "@/config/site";
import { getPublishedWork, getWorkListing, loadWorkMedia } from "@/features/reading/queries";
import { isSlug } from "@/lib/reading/public-address";
import { ogLocale, type Locale } from "@/lib/seo/metadata";
import { homeCardPath, workCardPath } from "@/lib/share/address";
import { CARD } from "@/lib/share/card-size";

/**
 * What a work's sharing card may show: read exactly as a visitor sees it. A protected work gives
 * its approved public title only, and its artwork is not even looked up (C7).
 */
export type ShareWork = { title: string; coverId: string | null };

export async function shareWork(slug: string): Promise<ShareWork | null> {
  if (!isSlug(slug)) return null;
  const work = await getPublishedWork(slug);
  if (work) {
    const { cover } = await loadWorkMedia(work.id);
    // Smallest first: enough for a 630 px panel, else the largest there is.
    const copy = cover.find((c) => Math.max(c.w, c.h) >= 630) ?? cover.at(-1);
    return { title: work.title, coverId: copy?.id ?? null };
  }
  const listing = await getWorkListing(slug);
  return listing ? { title: listing.title, coverId: null } : null;
}

/** The card of a page that is not a work: the site's own, in the page's language. */
export async function siteCard(locale: Locale) {
  const t = await getTranslations({ locale, namespace: "Footer" });
  return { url: homeCardPath(locale), ...CARD, alt: `${siteConfig.name}. ${t("tagline")}` };
}

type OpenGraph = NonNullable<Metadata["openGraph"]>;

/**
 * Everything a sharing service reads about a page. A page's own `openGraph` replaces the
 * layout's as a whole, so the site's name and the card are repeated here, in one place.
 */
export async function shareMetadata(page: {
  locale: Locale;
  type: "website" | "article";
  title: string;
  description?: string | undefined;
  path: string;
  publishedTime?: string;
  /** The work whose card is shown, by its address. */
  work?: string;
}): Promise<OpenGraph> {
  const work = page.work ? await shareWork(page.work).catch(() => null) : null;
  return {
    type: page.type,
    siteName: siteConfig.name,
    title: page.title,
    ...(page.description ? { description: page.description } : {}),
    locale: ogLocale(page.locale),
    url: `/${page.locale}${page.path === "/" ? "" : page.path}`,
    ...(page.publishedTime ? { publishedTime: page.publishedTime } : {}),
    images: [
      work
        ? {
            url: workCardPath(page.work!, work.title, work.coverId),
            ...CARD,
            alt: `${work.title}. ${siteConfig.author}`,
          }
        : await siteCard(page.locale),
    ],
  } as OpenGraph;
}
