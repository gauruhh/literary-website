import { useLocale, useTranslations } from "next-intl";
import { FORM_ICON, Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { LITERARY_FORMS } from "@/lib/content/types";

/**
 * Browse by form (the approved specimens): Poetry (feather), Stories (open book), Writings
 * (pen and line), Manga (panels), each with its name in the other language. The compact
 * variant is the empty-state version (search, empty catalogues).
 */
export function BrowseForms({
  compact = false,
  except,
}: {
  compact?: boolean;
  except?: (typeof LITERARY_FORMS)[number];
}) {
  const locale = useLocale();
  const nav = useTranslations("Nav");
  const forms = useTranslations("Forms");
  const other = locale === "en" ? "ne" : "en";
  return (
    <ul
      className={`browse-list ${compact ? "browse-list-compact" : ""}`}
      data-testid="browse-forms"
    >
      {LITERARY_FORMS.filter((form) => form !== except).map((form) => (
        <li key={form} className="card">
          <Link href={`/${form}`} className="card-link">
            <Icon name={FORM_ICON[form]} className="browse-icon" />
            <span className="browse-name">{nav(form)}</span>
            {compact ? null : (
              <span className="browse-other" lang={other}>
                {forms(`${form}.otherName`)}
              </span>
            )}
          </Link>
          <Icon name="arrow" className="card-arrow" />
        </li>
      ))}
    </ul>
  );
}
