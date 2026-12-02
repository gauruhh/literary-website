import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { getPublishedChapter } from "@/features/reading/queries";
import { ReadingHeader } from "@/features/reading/ReadingHeader";
import { textLang, WorkText } from "@/features/reading/WorkText";

/*
 * Public chapter page (Phase 3 M4). A chapter exists here only when it is published, not in
 * Trash, and its work is public (RLS: private.is_section_public).
 */
export const instant = false;

type Props = PageProps<"/[locale]/works/[slug]/[chapter]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, chapter } = await params;
  const found = await getPublishedChapter(slug, chapter);
  return found ? { title: `${found.title} · ${found.work.title}` } : {};
}

export default async function ChapterPage({ params }: Props) {
  const { locale: rawLocale, slug, chapter: chapterSlug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const chapter = await getPublishedChapter(slug, chapterSlug);
  if (!chapter) notFound();
  const t = await getTranslations({ locale, namespace: "Reading" });
  const { work } = chapter;

  return (
    <article className="mx-auto max-w-3xl px-5 sm:px-8" data-testid="chapter">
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
      <div className="py-10 text-lg">
        <WorkText doc={chapter.doc} lang={work.lang} locale={locale} />
      </div>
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
