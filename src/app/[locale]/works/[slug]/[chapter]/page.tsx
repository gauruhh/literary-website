import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedChapter } from "@/features/reading/queries";
import { ChapterView } from "@/features/reading/ChapterView";
import { ogLocale, pageAlternates } from "@/lib/seo/metadata";

/*
 * Public chapter page (Phase 3 M4). A chapter exists here only when it is published, not in
 * Trash, and its work is public (RLS: private.is_section_public).
 */
export const instant = false;

type Props = PageProps<"/[locale]/works/[slug]/[chapter]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: rawLocale, slug, chapter } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const found = await getPublishedChapter(slug, chapter);
  if (!found) return {};
  const path = `/works/${found.work.slug}/${found.slug}`;
  return {
    title: `${found.title} · ${found.work.title}`,
    alternates: pageAlternates(locale, path),
    openGraph: {
      type: "article",
      title: `${found.title} · ${found.work.title}`,
      locale: ogLocale(locale),
      url: `/${locale}${path}`,
    },
  };
}

export default async function ChapterPage({ params }: Props) {
  const { locale: rawLocale, slug, chapter: chapterSlug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const chapter = await getPublishedChapter(slug, chapterSlug);
  if (!chapter) notFound();
  return <ChapterView chapter={chapter} locale={locale} basePath="/works" perRequest={false} />;
}
