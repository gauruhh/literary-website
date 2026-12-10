import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { docToPlainText } from "@/lib/content/doc/model";
import { CollectionNav } from "@/features/reading/CollectionNav";
import { Reactions } from "@/features/engagement/Reactions";
import { Comments } from "@/features/comments/Comments";
import {
  getCollectionNeighbours,
  getPublishedWork,
  loadWorkMedia,
} from "@/features/reading/queries";
import { WorkCover } from "@/features/reading/WorkCover";
import { LazyReader } from "@/features/manga/reader/LazyReader";
import { readerLabelsFor } from "@/features/manga/reader/labels";
import { ResumeLink } from "@/features/reading/ResumeLink";
import { siteConfig } from "@/config/site";
import { JsonLd } from "@/lib/seo/JsonLd";
import { inLanguage, ogLocale, pageAlternates, schemaType } from "@/lib/seo/metadata";
import { ReadingHeader } from "@/features/reading/ReadingHeader";
import { textLang, WorkText } from "@/features/reading/WorkText";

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
  const work = await getPublishedWork(slug);
  if (!work) return {};
  // The author's own excerpt or subtitle; otherwise the site description from the layout.
  const description = work.excerpt?.trim() || work.subtitle?.trim() || undefined;
  return {
    title: work.title,
    description,
    alternates: pageAlternates(locale, `/works/${work.slug}`),
    openGraph: {
      type: "article",
      title: work.title,
      description,
      locale: ogLocale(locale),
      url: `/${locale}/works/${work.slug}`,
      publishedTime: work.publishedAt,
    },
  };
}

export default async function WorkPage({ params }: Props) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const work = await getPublishedWork(slug);
  if (!work) notFound();
  const t = await getTranslations({ locale, namespace: "Reading" });
  const hasIntro = docToPlainText(work.doc).trim().length > 0;
  // A failed read only hides the collection links; the work itself still shows.
  const collections = await getCollectionNeighbours(work.id).catch(() => []);
  const media = await loadWorkMedia(work.id);
  const pdf = media.pdf;
  const pdfLabels = pdf ? await readerLabelsFor(locale) : null;

  return (
    <article className={pdf ? "layout-viewport" : "layout-reading"} data-testid="work">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": schemaType(work.kind),
          name: work.title,
          inLanguage: inLanguage(work.lang),
          datePublished: work.publishedAt,
          url: new URL(`/${locale}/works/${work.slug}`, siteConfig.url).toString(),
          ...(work.chapters.length > 0 ? { numberOfChapters: work.chapters.length } : {}),
        }}
      />
      <ReadingHeader
        locale={locale}
        kind={work.kind}
        lang={work.lang}
        title={work.title}
        subtitle={work.subtitle}
        publishedAt={work.publishedAt}
      />
      <WorkCover cover={media.cover} locale={locale} />
      {hasIntro ? (
        <div className="py-10 text-lg">
          <WorkText
            doc={work.doc}
            lang={work.lang}
            locale={locale}
            sidenotes={work.kind === "essay"}
          />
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
                  href={`/works/${work.slug}/${chapter.slug}`}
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
      <Reactions workId={work.id} slug={work.slug} locale={locale} />
      <Comments workId={work.id} slug={work.slug} locale={locale} />
      <CollectionNav collections={collections} locale={locale} />
    </article>
  );
}
