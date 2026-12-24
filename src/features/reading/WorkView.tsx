import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { docToPlainText } from "@/lib/content/doc/model";
import { loadCatalogue } from "@/features/catalogue/queries";
import { estimateReadingMinutes } from "@/lib/content/reading-time";
import { WorkEnding } from "@/features/reading/WorkEnding";
import {
  loadFigureSources,
  loadTranslationPartners,
  type getCollectionNeighbours,
  type PublishedWork,
  type WorkMedia,
} from "@/features/reading/queries";
import { WorkCover } from "@/features/reading/WorkCover";
import { LazyReader } from "@/features/manga/reader/LazyReader";
import { readerLabelsFor } from "@/features/manga/reader/labels";
import { ResumeLink } from "@/features/reading/ResumeLink";
import { siteConfig } from "@/config/site";
import { JsonLd } from "@/lib/seo/JsonLd";
import { inLanguage, schemaType, translationLd } from "@/lib/seo/metadata";
import { TranslationLinks } from "@/features/reading/TranslationLinks";
import { EndMark, ReadingHeader } from "@/features/reading/ReadingHeader";
import { textLang, WorkText } from "@/features/reading/WorkText";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

/**
 * A work's reading view: the title opening, cover, text, chapters or PDF, the closing mark and
 * the ending (Read next, reactions, comments, explore; P7-5). For a chaptered work the author
 * marked complete (D5, migration 18), the ending follows its final chapter instead; until the
 * owner applies the migration no work has a status and the ending stays here. Shared by the public page (cached data, `/works`) and, for protected works, the
 * reader's per-request page under the account pages (`/account/read`, Phase 5 C7), where
 * engagement is read with the reader's own session and never cached.
 */
export async function WorkView({
  work,
  media,
  collections,
  locale,
  basePath,
  perRequest,
}: {
  work: PublishedWork;
  media: WorkMedia;
  collections: Awaited<ReturnType<typeof getCollectionNeighbours>>;
  locale: "ne" | "en";
  /** Where chapter links point: "/works" (public) or "/account/read" (protected). */
  basePath: "/works" | "/account/read";
  /** Protected reading: engagement per request with the reader's session; no JSON-LD. */
  perRequest: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "Reading" });
  const workT = await getTranslations({ locale, namespace: "Work" });
  // The cached catalogue: this work's card facts and status, and Read next. A failed read only
  // leaves those out.
  const catalogue = await loadCatalogue();
  const listing = catalogue?.works.find((entry) => entry.id === work.id);
  const completion = work.chapters.length > 0 ? (listing?.completion ?? null) : null;
  const endingOnFinalChapter = completion === "complete";
  const hasIntro =
    docToPlainText(work.doc).trim().length > 0 ||
    work.doc.content?.some((n) => n.type === "figure");
  const figures = hasIntro ? await loadFigureSources(work.doc, work.id, null, perRequest) : {};
  const pdf = media.pdf;
  const partners = await loadTranslationPartners(work.id, work.translationGroup);
  const workUrl = (slug: string) => new URL(`/${locale}/works/${slug}`, siteConfig.url).toString();
  const pdfLabels = pdf ? await readerLabelsFor(locale, "pdf") : null;
  // One quiet line of facts under the title (as on the cards).
  const facts: string[] = [];
  if (work.chapters.length > 0) facts.push(workT("chapters", { count: work.chapters.length }));
  else if (pdf) facts.push(workT("pages", { count: pdf.pages }));
  else if (listing && !listing.wordCount && (listing.figureCount ?? 0) > 0)
    facts.push(workT("images", { count: listing.figureCount! }));
  else if (listing && estimateReadingMinutes(listing) > 0)
    facts.push(workT("minutes", { minutes: estimateReadingMinutes(listing) }));
  // Phase 6: an estimated read is the end of the text coming into view, on a work without
  // chapters (chapters count on their own pages), or the PDF reader's last page (D2).
  const textEnd = hasIntro && work.chapters.length === 0 && !pdf;
  const beacon = (
    <AnalyticsBeacon
      kind={basePath === "/works" ? "work" : "reading"}
      locale={locale}
      work={work.id}
      end={textEnd}
    />
  );

  return (
    <article className={pdf ? "layout-viewport" : "layout-reading"} data-testid="work">
      {textEnd ? null : beacon}
      {perRequest ? null : (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": schemaType(work.kind),
            name: work.title,
            inLanguage: inLanguage(work.lang),
            datePublished: work.publishedAt,
            url: new URL(`/${locale}/works/${work.slug}`, siteConfig.url).toString(),
            ...(work.chapters.length > 0 ? { numberOfChapters: work.chapters.length } : {}),
            ...translationLd(work.translationGroup === work.id, partners, workUrl),
          }}
        />
      )}
      <ReadingHeader
        locale={locale}
        kind={work.kind}
        lang={work.lang}
        title={work.title}
        subtitle={work.subtitle}
        publishedAt={work.publishedAt}
        facts={facts}
        completion={completion}
      >
        <TranslationLinks partners={partners} locale={locale} />
      </ReadingHeader>
      <WorkCover cover={media.cover} locale={locale} compact={Boolean(pdf)} />
      {hasIntro ? (
        <div className="reading-body text-lg">
          <WorkText
            doc={work.doc}
            lang={work.lang}
            locale={locale}
            sidenotes={work.kind === "essay"}
            figures={figures}
          />
          {textEnd ? beacon : null}
        </div>
      ) : null}
      {work.chapters.length > 0 ? (
        <nav aria-labelledby="chapters" className="border-t border-parchment py-10">
          <h2 id="chapters" className="text-2xl">
            {t("chapters")}
          </h2>
          <ol className="mt-6 space-y-3" data-testid="chapters">
            {work.chapters.map((chapter, index) => (
              <li key={chapter.slug} className="flex flex-wrap items-baseline gap-3">
                {chapter.part && chapter.part.slug !== work.chapters[index - 1]?.part?.slug ? (
                  <h3
                    className="mt-4 w-full text-xl"
                    lang={textLang(work.lang)}
                    data-testid="part-heading"
                  >
                    {chapter.part.title}
                  </h3>
                ) : null}
                <span className="smallcaps min-w-16 text-sm text-ink-muted">
                  {t("chapterNumber", { number: toLocaleDigits(index + 1, locale) })}
                </span>
                <Link
                  href={`${basePath}/${work.slug}/${chapter.slug}`}
                  lang={textLang(work.lang)}
                  className="inline-flex min-h-6 items-center text-lg underline"
                >
                  {chapter.title}
                </Link>
              </li>
            ))}
          </ol>
          <ResumeLink
            workId={work.id}
            workSlug={work.slug}
            chapters={work.chapters}
            basePath={basePath}
            label={t("continueReading")}
            lang={textLang(work.lang)}
          />
        </nav>
      ) : null}
      {pdf && pdfLabels ? (
        <section className="py-6" data-testid="pdf-reader">
          <LazyReader
            pages={Array.from({ length: pdf.pages }, (_, i) => ({
              id: `p${i + 1}`,
              pdf: pdf.id,
              n: i + 1,
              w: null,
              h: null,
            }))}
            styleId={null}
            storageKey={`pdf:${work.id}`}
            defaultDir="ltr"
            fontClass=""
            labels={pdfLabels}
            locale={locale}
            lang={textLang(work.lang)}
          />
          {pdf.download ? (
            <p className="pt-4">
              <a
                href={`/media/${pdf.id}?download=${work.id}`}
                download={`${work.slug}.pdf`}
                className="inline-flex min-h-6 items-center underline"
                data-testid="pdf-download"
              >
                {t("downloadPdf")}
              </a>
            </p>
          ) : null}
        </section>
      ) : null}
      {work.chapters.length === 0 ? <EndMark locale={locale} /> : null}
      {endingOnFinalChapter ? null : (
        <WorkEnding
          work={work}
          locale={locale}
          perRequest={perRequest}
          collections={collections}
          catalogue={catalogue}
          exclude={new Set(partners.map((partner) => partner.id))}
          returnPath={`${basePath}/${work.slug}`}
        />
      )}
    </article>
  );
}
