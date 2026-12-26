import { Fragment } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { siteConfig } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { BrandMark } from "./BrandMark";
import { NAV_ITEMS } from "./nav-items";

/**
 * The approved footer (Option C, Phase 7 P7-3): the mark, the name and the tagline, the Explore
 * links (the four forms and the Collections & Series index, D9) and the copyright line, centred
 * on the surface. Only pages that exist are linked: About, Contact, Privacy and Terms wait for
 * D8. "Back to top" (P7-5 E1) is a plain link to the header, which takes focus (tabIndex -1), so
 * keyboard users continue from the top; no script and no floating button.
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
              {/* The spaces are real places to break the line: without them Firefox does not balance
                  the two lines (chrome.css). */}
              {NAV_ITEMS.map((item) => (
                <Fragment key={item.key}>
                  <li>
                    <Link href={item.href}>{nav(item.key)}</Link>
                  </li>{" "}
                </Fragment>
              ))}
              <li>
                <Link href="/collections">{t("collections")}</Link>
              </li>
            </ul>
          </nav>
          <p className="site-footer-copy">
            © {toLocaleDigits(siteConfig.copyrightYear, locale)} {name}. {t("rights")}
          </p>
          <a href="#top" className="site-footer-top" data-testid="back-to-top">
            <Icon name="right" className="site-icon" />
            {t("backToTop")}
          </a>
        </div>
      </div>
    </footer>
  );
}
