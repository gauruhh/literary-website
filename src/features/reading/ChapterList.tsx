import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { chapterGroups } from "./chapters";
import type { PublishedWork } from "./queries";
import { textLang } from "./WorkText";

/**
 * All chapters of the work on a chapter's page (Phase 7 P7-5 F, CHAPTER-01 to -04), with the
 * current one marked. `side` is the list beside the text on wide screens; `fold` is a native
 * disclosure for narrower ones, and for manga at every width (the page comes first there).
 * CSS shows one of the two. Server-rendered links and `<details>`: no script. The links are not
 * prefetched, so a long work never loads dozens of chapters.
 */
export async function ChapterList({
  work,
  current,
  basePath,
  locale,
  variant,
}: {
  work: PublishedWork;
  current: number;
  basePath: "/works" | "/account/read";
  locale: "ne" | "en";
  variant: "side" | "fold";
}) {
  const total = work.chapters.length;
  if (total < 2) return null;
  const t = await getTranslations({ locale, namespace: "Reading" });
  const digits = (n: number) => toLocaleDigits(n, locale);
  const lang = textLang(work.lang);
  const { earlier, near, later } = chapterGroups(total, current);

  const list = ([from, to]: [number, number]) => (
    <ol className="chapter-list" start={from + 1}>
      {work.chapters.slice(from, to).map((chapter, offset) => {
        const index = from + offset;
        // The part's title above its first chapter, and at the top of a shown group.
        const starts = offset === 0 || chapter.part?.slug !== work.chapters[index - 1]?.part?.slug;
        const part = starts ? chapter.part : null;
        return (
          <li key={chapter.slug}>
            {part ? (
              <p className="chapter-list-part" lang={lang}>
                {part.title}
              </p>
            ) : null}
            <Link
              href={`${basePath}/${work.slug}/${chapter.slug}`}
              prefetch={false}
              className="chapter-link"
              aria-current={index === current ? "page" : undefined}
            >
              <span className="chapter-link-n">
                {t("chapterNumber", { number: digits(index + 1) })}
              </span>{" "}
              <span lang={lang}>{chapter.title}</span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
  const more = (label: string, range: [number, number]) =>
    range[1] > range[0] ? (
      <details className="chapter-more">
        <summary>
          <Icon name="right" className="site-icon" />
          {label} ({digits(range[0] + 1)}–{digits(range[1])})
        </summary>
        {list(range)}
      </details>
    ) : null;
  const groups = (
    <>
      {more(t("earlierChapters"), earlier)}
      {list(near)}
      {more(t("laterChapters"), later)}
    </>
  );

  if (variant === "side") {
    return (
      <nav className="chapter-side" aria-label={t("allChapters")} data-testid="chapter-side">
        <div className="chapter-side-inner">
          <p className="chapter-side-heading">{t("chapters")}</p>
          {groups}
        </div>
      </nav>
    );
  }
  return (
    <nav className="chapter-fold" aria-label={t("allChapters")} data-testid="chapter-fold">
      <details>
        <summary>
          <Icon name="list" className="site-icon" />
          {t("allChapters")}
          <span className="chapter-fold-count">
            {digits(current + 1)} / {digits(total)}
          </span>
          <Icon name="right" className="site-icon chapter-fold-arrow" />
        </summary>
        {groups}
      </details>
    </nav>
  );
}
