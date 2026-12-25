import { useLocale, useTranslations } from "next-intl";
import { BrandMark } from "@/components/layout/BrandMark";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";

/**
 * The page that is not there (P7-6 C): an open book whose right-hand page is blank, with the
 * site's mark looking over it. The mark is the shared BrandMark, so the owner's original artwork
 * appears here too once it replaces the placeholder. Server-rendered: no script of its own.
 */
export function NotFoundScreen() {
  const t = useTranslations("NotFound");
  const locale = useLocale();
  return (
    <section className="layout-reading system-screen" data-testid="not-found">
      <div className="system-art" aria-hidden="true">
        <BrandMark large />
        <svg viewBox="0 0 200 84" focusable="false">
          <path
            className="system-art-page"
            d="M100 18C80 5 48 3 18 11v60c30-8 62-6 82 7 20-13 52-15 82-7V11c-30-8-62-6-82 7Z"
          />
          <path d="M100 18v60" />
          <path
            className="system-art-lines"
            d="M32 25c18-3 36-2 54 5M32 37c18-3 36-2 54 5M32 49c12-2 24-2 36 1"
          />
          <path className="system-art-ribbon" d="M150 9v25l5-5 5 5V10" />
        </svg>
      </div>
      <p className="system-code">{toLocaleDigits(404, locale)}</p>
      <h1>{t("title")}</h1>
      <p className="system-text">{t("body")}</p>
      <p className="system-actions">
        <Link href="/" className="button">
          {t("home")}
        </Link>
        <Link href="/search" className="text-link">
          <Icon name="search" className="site-icon" />
          {t("search")}
        </Link>
      </p>
    </section>
  );
}
