import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { estimateReadingMinutes } from "@/lib/content/reading-time";
import type { PublicationSummary } from "@/lib/content/types";
import { PlaceholderBadge } from "./PlaceholderBadge";

type PublicationIndexProps = {
  works: readonly PublicationSummary[];
  caption?: string;
};

/**
 * A table-of-contents list: number, title, dotted leader, form and reading time.
 * Used for "Recently published" instead of a grid of cards.
 */
export function PublicationIndex({ works, caption }: PublicationIndexProps) {
  const t = useTranslations("Work");
  const nav = useTranslations("Nav");
  const format = useFormatter();

  return (
    <ol aria-label={caption} className="divide-y divide-parchment border-y border-parchment">
      {works.map((work, index) => {
        const minutes = estimateReadingMinutes(work);
        return (
          <li key={work.id} className="py-3.5" data-testid="index-row">
            <div className="flex items-baseline gap-3 sm:gap-4">
              <span className="w-7 shrink-0 text-sm text-ink-muted tabular-nums">
                {format.number(index + 1, { minimumIntegerDigits: 2 })}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline">
                  <span lang={work.lang} className="font-display text-lg text-ink sm:text-xl">
                    {work.href ? (
                      <Link href={work.href} className="no-underline hover:underline">
                        {work.title}
                      </Link>
                    ) : (
                      work.title
                    )}
                  </span>
                  <span aria-hidden="true" className="leader hidden sm:block" />
                  <span className="smallcaps hidden shrink-0 text-sm text-sepia-text sm:inline">
                    {nav(work.form)}
                  </span>
                </div>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
                  <span className="smallcaps text-sepia-text sm:hidden">{nav(work.form)}</span>
                  <span aria-hidden="true" className="text-parchment sm:hidden">
                    ·
                  </span>
                  {minutes > 0 && <span>{t("minutes", { minutes })}</span>}
                  <span aria-hidden="true" className="text-parchment">
                    ·
                  </span>
                  <span>
                    {format.dateTime(new Date(`${work.publishedOn}T00:00:00Z`), {
                      dateStyle: "medium",
                    })}
                  </span>
                  {work.isPlaceholder && <PlaceholderBadge className="ms-1" />}
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
