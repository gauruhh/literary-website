import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getPublishedChapter } from "@/features/reading/queries";
import { ChapterView } from "@/features/reading/ChapterView";
import { shareMetadata } from "@/features/share/queries";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { pageAlternates } from "@/lib/seo/metadata";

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
  // The owner's form (2026-12-28): "Chapter 3 – Story Name", in the page's language.
  const t = await getTranslations({ locale, namespace: "Reading" });
  const title = t("chapterTab", {
    number: toLocaleDigits(found.index + 1, locale),
    work: found.work.title,
  });
  return {
    title,
    alternates: pageAlternates(locale, path),
    openGraph: await shareMetadata({
      locale,
      type: "article",
      title,
      path,
      work: found.work.slug,
    }),
  };
}

export default async function ChapterPage({ params }: Props) {
  const { locale: rawLocale, slug, chapter: chapterSlug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const chapter = await getPublishedChapter(slug, chapterSlug);
  if (!chapter) notFound();
  return <ChapterView chapter={chapter} locale={locale} basePath="/works" perRequest={false} />;
}
