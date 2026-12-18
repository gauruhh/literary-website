import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import type { PublicationSummary } from "@/lib/content/types";
import { PublicationMeta } from "./PublicationMeta";
import { VerseBlock } from "./VerseBlock";

/**
 * A work in a numbered index (the approved specimens: the favourites, the poetry catalogue):
 * the number, the title (the whole row is its link), a poem's first lines in the poetry list,
 * the metadata or just the form, an arrow.
 */
export function IndexRow({
  work,
  n,
  locale,
  formOnly = false,
  preview = [],
}: {
  work: PublicationSummary;
  n: number;
  locale: string;
  formOnly?: boolean;
  /** Verse lines under the title, exactly as authored (the poetry list, P7-5). */
  preview?: readonly string[];
}) {
  const t = useTranslations("Work");
  return (
    <li className="card index-row" data-testid="index-row">
      <span aria-hidden="true" className="index-n" lang={locale}>
        {toLocaleDigits(String(n).padStart(2, "0"), locale)}
      </span>
      <h3 lang={work.lang} className="card-title">
        {work.href ? (
          <Link href={work.href} className="card-link">
            {work.title}
          </Link>
        ) : (
          work.title
        )}
      </h3>
      {preview.length > 0 ? (
        <VerseBlock
          lang={work.lang}
          stanzas={[preview]}
          className="index-preview"
          testId="poem-preview"
        />
      ) : null}
      {formOnly ? (
        <p className="card-meta">
          <span>{t(`form.${work.form}`)}</span>
          {work.isProtected && (
            <span className="card-lock" data-testid="protected-badge">
              <Icon name="lock" className="site-icon" />
              {t("protected")}
            </span>
          )}
        </p>
      ) : (
        <PublicationMeta work={work} />
      )}
      <Icon name="arrow" className="card-arrow" />
    </li>
  );
}
