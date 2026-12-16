import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import type { PublicationSummary } from "@/lib/content/types";
import { PublicationMeta } from "./PublicationMeta";

/**
 * A writing as an entry (the approved writings catalogue): the kind ("Illustrated" for a work
 * made only of images), the title, its opening or description in two lines (clamped by CSS;
 * the text is never changed), the metadata and an arrow.
 */
export function EntryCard({ work }: { work: PublicationSummary }) {
  const t = useTranslations("Work");
  const page = useTranslations("FormPage");
  const imageOnly = !work.wordCount && (work.figureCount ?? 0) > 0;
  const opening = work.opening.join(" ");
  return (
    <article className="card entry" data-testid="entry-card">
      <p className="card-kicker">{imageOnly ? page("illustrated") : t(`form.${work.form}`)}</p>
      <h3 lang={work.lang} className="card-title">
        {work.href ? (
          <Link href={work.href} className="card-link">
            {work.title}
          </Link>
        ) : (
          work.title
        )}
      </h3>
      {opening ? (
        <p lang={work.lang} className="entry-desc clamp-2">
          {opening}
        </p>
      ) : null}
      <PublicationMeta work={work} />
      <Icon name="arrow" className="card-arrow" />
    </article>
  );
}
