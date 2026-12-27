import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";

/**
 * The page that is not there (P7-6 C; the owner's system references, 2026-12-28): the signature
 * (system.css), the code, and the way home, with search kept as a quiet second way on.
 * Server-rendered: no script of its own.
 */
export function NotFoundScreen() {
  const t = useTranslations("NotFound");
  const locale = useLocale();
  return (
    <section className="layout-reading system-screen brand-screen" data-testid="not-found">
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
