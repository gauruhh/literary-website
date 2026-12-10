import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { getPublishedChapter } from "@/features/reading/queries";
import { ReadingHeader } from "@/features/reading/ReadingHeader";
import { RememberChapter } from "@/features/reading/RememberChapter";
import { siteConfig } from "@/config/site";
import { JsonLd } from "@/lib/seo/JsonLd";
import { inLanguage, ogLocale, pageAlternates, schemaType } from "@/lib/seo/metadata";
import { textLang, WorkText } from "@/features/reading/WorkText";
import { MangaReader, type ReaderLabels } from "@/features/manga/reader/MangaReader";
import { mangaFontVariables } from "@/styles/fonts";

const READER_LABELS = [
  "region",
  "previous",
  "next",
  "counter",
  "counterSpread",
  "goTo",
  "layout",
  "single",
  "spread",
  "vertical",
  "direction",
  "ltr",
  "rtl",
  "theme",
  "themeSystem",
  "themeLight",
  "themeDark",
  "zoomIn",
  "zoomOut",
  "zoomReset",
  "fullscreen",
  "exitFullscreen",
  "loading",
  "failed",
] as const satisfies readonly (keyof ReaderLabels)[];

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
  const t = await getTranslations({ locale, namespace: "Reading" });
  const { work } = chapter;
  const manga = chapter.manga;
  let readerLabels: ReaderLabels | null = null;
  if (manga) {
    const r = await getTranslations({ locale, namespace: "MangaReader" });
    // Raw texts: the reader fills in {page}, {total} and the rest in the reader's digits.
    readerLabels = Object.fromEntries(
      READER_LABELS.map((key) => [key, r.raw(key) as string]),
    ) as ReaderLabels;
  }

  return (
    <article className={manga ? "layout-viewport" : "layout-reading"} data-testid="chapter">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Chapter",
          name: chapter.title,
          position: chapter.index + 1,
          inLanguage: inLanguage(work.lang),
          url: new URL(`/${locale}/works/${work.slug}/${chapter.slug}`, siteConfig.url).toString(),
          isPartOf: {
            "@type": schemaType(work.kind),
            name: work.title,
            url: new URL(`/${locale}/works/${work.slug}`, siteConfig.url).toString(),
          },
        }}
      />
      <ReadingHeader
        locale={locale}
        kind={work.kind}
        lang={work.lang}
        title={chapter.title}
        above={
          <p>
            <Link
              href={`/works/${work.slug}`}
              lang={textLang(work.lang)}
              className="inline-flex min-h-6 items-center underline"
            >
              {work.title}
            </Link>
            <span className="smallcaps text-sm">
              {" · "}
              {t("chapterNumber", { number: toLocaleDigits(chapter.index + 1, locale) })}
            </span>
          </p>
        }
      />
      {manga && readerLabels ? (
        <div className="py-6">
          <MangaReader
            pages={manga.pages}
            styleId={manga.style ?? null}
            storageKey={`manga:${work.id}:${chapter.slug}`}
            defaultDir={work.readingDirection}
            fontClass={mangaFontVariables}
            labels={readerLabels}
            locale={locale}
            lang={textLang(work.lang)}
          />
        </div>
      ) : chapter.doc ? (
        <div className="py-10 text-lg">
          <WorkText
            doc={chapter.doc}
            lang={work.lang}
            locale={locale}
            sidenotes={work.kind === "essay"}
          />
        </div>
      ) : null}
      <RememberChapter workId={work.id} chapter={chapter.slug} />
      <nav
        aria-label={t("chapterNav")}
        className="flex flex-wrap justify-between gap-4 border-t border-parchment py-8"
      >
        {chapter.previous ? (
          <Link
            href={`/works/${work.slug}/${chapter.previous.slug}`}
            rel="prev"
            className="inline-flex min-h-6 flex-col underline"
          >
            <span className="smallcaps text-sm text-ink-muted">{t("previous")}</span>
            <span lang={textLang(work.lang)}>{chapter.previous.title}</span>
          </Link>
        ) : (
          <Link href={`/works/${work.slug}`} className="inline-flex min-h-6 items-center underline">
            {t("backToWork")}
          </Link>
        )}
        {chapter.next ? (
          <Link
            href={`/works/${work.slug}/${chapter.next.slug}`}
            rel="next"
            className="inline-flex min-h-6 flex-col text-end underline"
          >
            <span className="smallcaps text-sm text-ink-muted">{t("next")}</span>
            <span lang={textLang(work.lang)}>{chapter.next.title}</span>
          </Link>
        ) : null}
      </nav>
    </article>
  );
}
