import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { loadFigureSources, type PublishedChapter } from "@/features/reading/queries";
import { ReadingHeader } from "@/features/reading/ReadingHeader";
import { RememberChapter } from "@/features/reading/RememberChapter";
import { readerLabelsFor } from "@/features/manga/reader/labels";
import { siteConfig } from "@/config/site";
import { JsonLd } from "@/lib/seo/JsonLd";
import { inLanguage, schemaType } from "@/lib/seo/metadata";
import { textLang, WorkText } from "@/features/reading/WorkText";
import type { ReaderLabels } from "@/features/manga/reader/MangaReader";
import { LazyReader } from "@/features/manga/reader/LazyReader";
import { mangaFontVariables } from "@/styles/manga-fonts";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

/**
 * A chapter's reading view, shared by the public chapter page (`/works`) and, for protected
 * works, the reader's per-request page under the account pages (`/account/read`, C7).
 */
export async function ChapterView({
  chapter,
  locale,
  basePath,
  perRequest,
}: {
  chapter: PublishedChapter;
  locale: "ne" | "en";
  basePath: "/works" | "/account/read";
  /** Protected reading: no JSON-LD (the page is private and never indexed). */
  perRequest: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "Reading" });
  const { work } = chapter;
  const manga = chapter.manga;
  // Phase 6: the end of the chapter's text, or the manga reader's last page (D2).
  const beacon = (
    <AnalyticsBeacon
      kind={basePath === "/works" ? "chapter" : "reading"}
      locale={locale}
      work={work.id}
      end={!manga && Boolean(chapter.doc)}
    />
  );
  const figures = await loadFigureSources(chapter.doc, work.id, chapter.id, perRequest);
  let readerLabels: ReaderLabels | null = null;
  if (manga) {
    readerLabels = await readerLabelsFor(locale);
  }

  return (
    <article className={manga ? "layout-viewport" : "layout-reading"} data-testid="chapter">
      {!manga && chapter.doc ? null : beacon}
      {perRequest ? null : (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "Chapter",
            name: chapter.title,
            position: chapter.index + 1,
            inLanguage: inLanguage(work.lang),
            url: new URL(
              `/${locale}/works/${work.slug}/${chapter.slug}`,
              siteConfig.url,
            ).toString(),
            isPartOf: {
              "@type": schemaType(work.kind),
              name: work.title,
              url: new URL(`/${locale}/works/${work.slug}`, siteConfig.url).toString(),
            },
          }}
        />
      )}
      <ReadingHeader
        locale={locale}
        kind={work.kind}
        lang={work.lang}
        title={chapter.title}
        above={
          <p>
            <Link
              href={`${basePath}/${work.slug}`}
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
          <LazyReader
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
            figures={figures}
          />
          {beacon}
        </div>
      ) : null}
      <RememberChapter workId={work.id} chapter={chapter.slug} />
      <nav
        aria-label={t("chapterNav")}
        className="flex flex-wrap justify-between gap-4 border-t border-parchment py-8"
      >
        {chapter.previous ? (
          <Link
            href={`${basePath}/${work.slug}/${chapter.previous.slug}`}
            rel="prev"
            className="inline-flex min-h-6 flex-col underline"
          >
            <span className="smallcaps text-sm text-ink-muted">{t("previous")}</span>
            <span lang={textLang(work.lang)}>{chapter.previous.title}</span>
          </Link>
        ) : (
          <Link
            href={`${basePath}/${work.slug}`}
            className="inline-flex min-h-6 items-center underline"
          >
            {t("backToWork")}
          </Link>
        )}
        {chapter.next ? (
          <Link
            href={`${basePath}/${work.slug}/${chapter.next.slug}`}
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
