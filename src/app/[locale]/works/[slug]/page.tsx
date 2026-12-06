import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { docToPlainText } from "@/lib/content/doc/model";
import { getPublishedWork } from "@/features/reading/queries";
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
  const { slug } = await params;
  const work = await getPublishedWork(slug);
  return work ? { title: work.title } : {};
}

export default async function WorkPage({ params }: Props) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const work = await getPublishedWork(slug);
  if (!work) notFound();
  const t = await getTranslations({ locale, namespace: "Reading" });
  const hasIntro = docToPlainText(work.doc).trim().length > 0;

  return (
    <article className="mx-auto max-w-3xl px-5 sm:px-8" data-testid="work">
      <ReadingHeader
        locale={locale}
        kind={work.kind}
        lang={work.lang}
        title={work.title}
        subtitle={work.subtitle}
        publishedAt={work.publishedAt}
      />
      {hasIntro ? (
        <div className="py-10 text-lg">
          <WorkText doc={work.doc} lang={work.lang} locale={locale} />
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
        </nav>
      ) : null}
    </article>
  );
}
