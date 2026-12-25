import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import {
  getCollectionNeighbours,
  loadFigureSources,
  loadTranslationPartners,
  type PublishedChapter,
} from "@/features/reading/queries";
import { EndMark, ReadingHeader } from "@/features/reading/ReadingHeader";
import { Icon } from "@/components/ui/Icon";
import { loadCatalogue } from "@/features/catalogue/queries";
import { WorkEnding } from "@/features/reading/WorkEnding";
import { RememberChapter } from "@/features/reading/RememberChapter";
import { ChapterList } from "@/features/reading/ChapterList";
import { textMinutes } from "@/features/reading/chapters";
import { readerLabelsFor } from "@/features/manga/reader/labels";
import { siteConfig } from "@/config/site";
import { JsonLd } from "@/lib/seo/JsonLd";
import { inLanguage, schemaType } from "@/lib/seo/metadata";
import { textLang, WorkText } from "@/features/reading/WorkText";
import type { ReaderLabels } from "@/features/manga/reader/MangaReader";
import { LazyReader } from "@/features/manga/reader/LazyReader";
import { isPdfPage } from "@/lib/manga/model";
import { mangaFontVariables } from "@/styles/manga-fonts";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

/**
 * A chapter's reading view, shared by the public chapter page (`/works`) and, for protected
 * works, the reader's per-request page under the account pages (`/account/read`, C7).
 * Chapters carry reading navigation only (P7-5): no reactions, comments or recommendations.
 * The one exception is the final chapter of a work the author marked complete (D5, migration
 * 18): the work's ending (Read next, reactions, comments) follows it. Until the owner applies
 * the migration no work has a status, so the ending stays on the work's page.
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
  const workT = await getTranslations({ locale, namespace: "Work" });
  const { work } = chapter;
  const manga = chapter.manga;
  // P7-5 Batch C (owner, 2026-12-17): the previous and next chapters of a paged work open at
  // their first page (the reader follows #p-1), not at a place remembered from an earlier read.
  // Text chapters open at their top as usual.
  const opening = manga ? "#p-1" : "";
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
  // D5: only the final chapter asks whether the work is complete.
  const catalogue = chapter.next ? null : await loadCatalogue();
  const complete =
    !chapter.next &&
    catalogue?.works.find((entry) => entry.id === work.id)?.completion === "complete";
  let readerLabels: ReaderLabels | null = null;
  if (manga) {
    readerLabels = await readerLabelsFor(locale);
  }

  // CHAPTER-05: only where an estimate exists; never for a protected work.
  const minutes = !perRequest && chapter.doc ? textMinutes(work, [{ doc: chapter.doc }]) : null;
  const list = { work, current: chapter.index, basePath, locale };

  return (
    <article
      className={manga ? "layout-viewport" : "layout-reading chapter-page"}
      data-testid="chapter"
      // MANGA-LANDING-08 (owner, 2026-12-25): between a manga's chapters the footer is compact.
      data-footer={manga && chapter.next ? "compact" : undefined}
    >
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
        back={{ href: `${basePath}/${work.slug}`, label: work.title, lang: work.lang }}
        kicker={t("chapterOf", {
          number: toLocaleDigits(chapter.index + 1, locale),
          total: toLocaleDigits(work.chapters.length, locale),
        })}
        facts={minutes ? [workT("minutes", { minutes })] : []}
      />
      {manga ? null : (
        <>
          <ChapterList {...list} variant="side" />
          <ChapterList {...list} variant="fold" />
        </>
      )}
      {manga && readerLabels ? (
        <div className="py-6">
          <LazyReader
            pages={manga.pages}
            styleId={manga.style ?? null}
            storageKey={`manga:${work.id}:${chapter.slug}`}
            settingsKey={`manga-settings:${work.id}`}
            // OD-07 (owner, 2026-12-25): phones scroll image and HTML manga; a PDF opens one page
            // at a time on every device.
            phoneScroll={!manga.pages.some(isPdfPage)}
            early={{
              nonce: perRequest ? ((await headers()).get("x-nonce") ?? undefined) : undefined,
            }}
            defaultDir={work.readingDirection}
            fontClass={mangaFontVariables}
            labels={readerLabels}
            locale={locale}
            lang={textLang(work.lang)}
            nextChapter={
              chapter.next
                ? {
                    href: `${basePath}/${work.slug}/${chapter.next.slug}#p-1`,
                    title: chapter.next.title,
                    lang: textLang(work.lang),
                  }
                : undefined
            }
          />
        </div>
      ) : chapter.doc ? (
        <div className="reading-body text-lg">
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
      {complete ? (
        <EndMark locale={locale} label={t("storyEnds")} />
      ) : !manga && chapter.doc ? (
        <EndMark locale={locale} />
      ) : null}
      {/* Manga: the page comes first (Batch C), so the list follows the reader. */}
      {manga ? <ChapterList {...list} variant="fold" /> : null}
      <nav aria-label={t("chapterNav")} className="chapter-nav">
        {chapter.previous ? (
          <Link
            href={`${basePath}/${work.slug}/${chapter.previous.slug}${opening}`}
            rel="prev"
            className="chapter-nav-previous"
          >
            <Icon name="left" className="site-icon" />
            <span>
              <span className="smallcaps">{t("previous")}</span>
              <span className="chapter-nav-title" lang={textLang(work.lang)}>
                {chapter.previous.title}
              </span>
            </span>
          </Link>
        ) : (
          <Link href={`${basePath}/${work.slug}`} className="text-link">
            <Icon name="left" className="site-icon" />
            {t("backToWork")}
          </Link>
        )}
        {chapter.next ? (
          <Link
            href={`${basePath}/${work.slug}/${chapter.next.slug}${opening}`}
            rel="next"
            className="read-next-primary chapter-nav-next"
          >
            <span className="smallcaps">{t("next")}</span>
            <span className="read-next-title" lang={textLang(work.lang)}>
              {chapter.next.title}
            </span>
            <Icon name="right" className="site-icon read-next-arrow" />
          </Link>
        ) : null}
      </nav>
      {complete ? (
        <WorkEnding
          work={work}
          locale={locale}
          perRequest={perRequest}
          collections={await getCollectionNeighbours(work.id).catch(() => [])}
          catalogue={catalogue}
          exclude={
            new Set(
              (await loadTranslationPartners(work.id, work.translationGroup)).map((p) => p.id),
            )
          }
          returnPath={`${basePath}/${work.slug}/${chapter.slug}`}
        />
      ) : null}
    </article>
  );
}
