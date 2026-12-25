import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import type { PublishedWork } from "./queries";
import { textLang } from "./WorkText";

/**
 * A manga's chapters as cards, grouped by part (Phase 7 P7-5 F, MANGA-LANDING-05). Without
 * pictures: visitors cannot look up a chapter cover's public copy before a database function
 * exists for it (owner, 2026-12-25), and a protected page is never used as a picture.
 */
export async function ChapterCards({
  work,
  basePath,
  locale,
}: {
  work: PublishedWork;
  basePath: "/works" | "/account/read";
  locale: "ne" | "en";
}) {
  const t = await getTranslations({ locale, namespace: "Reading" });
  const groups: { part: string | null; from: number; chapters: PublishedWork["chapters"] }[] = [];
  work.chapters.forEach((chapter, index) => {
    if (index === 0 || chapter.part?.slug !== work.chapters[index - 1]!.part?.slug)
      groups.push({ part: chapter.part?.title ?? null, from: index, chapters: [] });
    groups[groups.length - 1]!.chapters.push(chapter);
  });
  return (
    <div className="chapter-cards" data-testid="chapters">
      {groups.map((group) => (
        <div key={group.from}>
          {group.part ? (
            <h3 className="text-xl" lang={textLang(work.lang)} data-testid="part-heading">
              {group.part}
            </h3>
          ) : null}
          <ol start={group.from + 1}>
            {group.chapters.map((chapter, offset) => (
              <li key={chapter.slug} className="card chapter-card" data-testid="chapter-card">
                <p className="card-kicker">
                  {t("chapterNumber", { number: toLocaleDigits(group.from + offset + 1, locale) })}
                </p>
                <p className="card-title" lang={textLang(work.lang)}>
                  <Link
                    href={`${basePath}/${work.slug}/${chapter.slug}`}
                    prefetch={false}
                    className="card-link"
                  >
                    {chapter.title}
                  </Link>
                </p>
                <Icon name="arrow" className="card-arrow" />
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
