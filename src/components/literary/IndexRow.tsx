import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import type { PublicationSummary } from "@/lib/content/types";
import { PublicationMeta } from "./PublicationMeta";

/**
 * A work in a numbered index (the approved specimens: the favourites, the poetry catalogue):
 * the number, the title (the whole row is its link), the metadata or just the form, an arrow.
 */
export function IndexRow({
  work,
  n,
  locale,
  formOnly = false,
}: {
  work: PublicationSummary;
  n: number;
  locale: string;
  formOnly?: boolean;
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
