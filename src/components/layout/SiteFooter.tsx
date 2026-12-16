import { useLocale, useTranslations } from "next-intl";
import { siteConfig } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { BrandMark } from "./BrandMark";
import { NAV_ITEMS } from "./nav-items";

/**
 * The approved footer (Option C, Phase 7 P7-3): the mark, the name and the tagline, the Explore
 * links (the four forms and the Collections & Series index, D9) and the copyright line, centred
 * on the surface. Only pages that exist are linked: About, Contact, Privacy and Terms wait for
 * D8.
 */
export function SiteFooter() {
  const locale = useLocale();
  const t = useTranslations("Footer");
  const nav = useTranslations("Nav");
  const meta = useTranslations("Meta");
  const name = siteConfig.name[locale];

  return (
    <footer className="site-footer">
      <div className="layout-full site-footer-inner">
        <div className="site-footer-content">
          <BrandMark large />
          <p className="site-footer-name" lang={locale === "en" ? "en" : "ne"}>
            {name}
            {siteConfig.nameIsPlaceholder && (
              <span className="sr-only"> ({meta("placeholderName")})</span>
            )}
          </p>
          <p className="site-footer-tagline">{t("tagline")}</p>
          <hr className="site-footer-rule" />
          <p aria-hidden="true" className="card-kicker">
            {t("explore")}
          </p>
          <nav aria-label={t("explore")}>
            <ul className="site-footer-links">
              {NAV_ITEMS.map((item) => (
                <li key={item.key}>
                  <Link href={item.href}>{nav(item.key)}</Link>
                </li>
              ))}
              <li>
                <Link href="/collections">{t("collections")}</Link>
              </li>
            </ul>
          </nav>
          <p className="site-footer-copy">
            © {toLocaleDigits(siteConfig.copyrightYear, locale)} {name}. {t("rights")}
          </p>
        </div>
      </div>
    </footer>
  );
}
