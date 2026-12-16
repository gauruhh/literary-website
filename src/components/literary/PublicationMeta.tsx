import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { estimateReadingMinutes } from "@/lib/content/reading-time";
import { shortDate } from "@/lib/i18n/dates";
import type { PublicationSummary } from "@/lib/content/types";
import { PlaceholderBadge } from "./PlaceholderBadge";

type PublicationMetaProps = {
  work: PublicationSummary;
  showDate?: boolean;
  className?: string;
};

/**
 * Card metadata (Phase 7 P7-3): reading time, or the images of an image-only work, or chapters
 * and pages; the short publication date; the lock of a protected work; the placeholder marker.
 * A protected work's card carries only the public catalogue fields (C7): no reading time and
 * no chapter count are known for it.
 */
export function PublicationMeta({ work, showDate = true, className = "" }: PublicationMetaProps) {
  const t = useTranslations("Work");
  const locale = useLocale();
  const minutes = estimateReadingMinutes(work);
  const imageOnly = !work.wordCount && (work.figureCount ?? 0) > 0;

  const parts: string[] = [];
  if (imageOnly) parts.push(t("images", { count: work.figureCount! }));
  else if (minutes > 0) parts.push(t("minutes", { minutes }));
  if (work.form === "manga" && work.pageCount) parts.push(t("pages", { count: work.pageCount }));
  else if (work.chapterCount && work.chapterCount > 1)
    parts.push(t("chapters", { count: work.chapterCount }));
  // Day, month, year in both languages (P7-4); an empty part never leaves a separator.
  const date = showDate ? shortDate(work.publishedOn, locale) : "";
  if (date) parts.push(date);

  return (
    <p className={`card-meta ${className}`}>
      {parts.map((part, index) => (
        <span key={index} className="inline-flex items-center gap-2">
          {index > 0 && (
            <span aria-hidden="true" className="card-meta-sep">
              ·
            </span>
          )}
          {part}
        </span>
      ))}
      {/* C7: readable with the work's key only; no opening text is shown for it. */}
      {work.isProtected && (
        <span className="card-lock" data-testid="protected-badge">
          <Icon name="lock" className="site-icon" />
          {t("protected")}
        </span>
      )}
      {work.isPlaceholder && <PlaceholderBadge className="ms-1" />}
    </p>
  );
}
