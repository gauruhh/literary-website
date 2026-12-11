import { useFormatter, useTranslations } from "next-intl";
import { estimateReadingMinutes } from "@/lib/content/reading-time";
import type { PublicationSummary } from "@/lib/content/types";
import { PlaceholderBadge } from "./PlaceholderBadge";

type PublicationMetaProps = {
  work: PublicationSummary;
  showDate?: boolean;
  className?: string;
};

/** Reading time · chapters/pages · date · placeholder marker. */
export function PublicationMeta({ work, showDate = true, className = "" }: PublicationMetaProps) {
  const t = useTranslations("Work");
  const format = useFormatter();
  const minutes = estimateReadingMinutes(work);

  const parts: string[] = [];
  if (minutes > 0) parts.push(t("minutes", { minutes }));
  if (work.form === "manga" && work.pageCount) parts.push(t("pages", { count: work.pageCount }));
  else if (work.chapterCount && work.chapterCount > 1)
    parts.push(t("chapters", { count: work.chapterCount }));
  if (showDate) {
    parts.push(format.dateTime(new Date(`${work.publishedOn}T00:00:00Z`), { dateStyle: "medium" }));
  }

  return (
    <p
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted ${className}`}
    >
      {parts.map((part, index) => (
        <span key={index} className="flex items-center gap-2">
          {index > 0 && (
            <span aria-hidden="true" className="text-parchment">
              ·
            </span>
          )}
          {part}
        </span>
      ))}
      {/* C7: readable with the work's key only; no opening text is shown for it. */}
      {work.isProtected && (
        <span
          className="rounded border border-parchment px-1.5 text-xs text-ink-muted"
          data-testid="protected-badge"
        >
          {t("protected")}
        </span>
      )}
      {work.isPlaceholder && <PlaceholderBadge className="ms-1" />}
    </p>
  );
}
