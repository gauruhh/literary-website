import { cacheLife } from "next/cache";
import { Fragment } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { siteConfig } from "@/config/site";
import { PreferencesLink } from "@/features/consent/CookieChoice";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { Logo } from "./Logo";
import { NAV_ITEMS } from "./nav-items";
import { SocialLinks } from "./SocialLinks";

/**
 * The approved footer (the owner's branding package, 2026-12-28): the original signature artwork
 * (on a cream circle in the dark theme), the name, the tagline and the author's pages elsewhere,
 * then the Explore and Information links and the copyright line. One centred column on phones
 * and tablets; on wide screens the brand stands beside two columns of links. "Back to top"
 * (P7-5 E1) is a plain link to the header, which takes focus (tabIndex -1), so keyboard users
 * continue from the top; no script and no floating button.
 */
export function SiteFooter() {
  const locale = useLocale();
  const t = useTranslations("Footer");
  const nav = useTranslations("Nav");
  const groups = [
    {
      key: "explore",
      links: [
        ...NAV_ITEMS.map((item) => ({ href: item.href, label: nav(item.key) })),
        { href: "/collections", label: t("collections") },
      ],
    },
    {
      key: "information",
      links: (["about", "contact", "help", "privacy", "terms"] as const).map((page) => ({
        href: `/${page}`,
        label: t(page),
      })),
    },
  ] as const;

  return (
    <footer className="site-footer">
      <div className="layout-full site-footer-inner">
        <div className="site-footer-content">
          <div className="site-footer-brand">
            <span className="site-footer-mark">
              <Logo name="outline" lazy />
            </span>
            <p className="site-footer-name" lang="en">
              {siteConfig.name}
            </p>
            <p className="site-footer-tagline">{t("tagline")}</p>
            <SocialLinks />
          </div>
          {groups.map((group) => (
            <div key={group.key} className="site-footer-group">
              <p aria-hidden="true" className="card-kicker">
                {t(group.key)}
              </p>
              <nav aria-label={t(group.key)}>
                <ul className="site-footer-links">
                  {/* The spaces are real places to break the line: without them Firefox does not
                      balance the two lines (chrome.css). */}
                  {group.links.map((link) => (
                    <Fragment key={link.href}>
                      <li>
                        <Link href={link.href}>{link.label}</Link>
                      </li>{" "}
                    </Fragment>
                  ))}
                  {group.key === "information" ? (
                    <li>
                      <PreferencesLink className="">{t("cookies")}</PreferencesLink>
                    </li>
                  ) : null}
                </ul>
              </nav>
            </div>
          ))}
          <div className="site-footer-end">
            <p className="site-footer-copy">
              © <CurrentYear locale={locale} /> <span lang="en">{siteConfig.author}</span>.{" "}
              {t("rights")}
            </p>
            <a href="#top" className="site-footer-top" data-testid="back-to-top">
              <Icon name="right" className="site-icon" />
              {t("backToTop")}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

/** The year in Nepal, looked at again once a day: the pages around it are prepared in advance. */
async function CurrentYear({ locale }: { locale: string }) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 86_400, expire: 31_536_000 });
  const year = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Kathmandu" });
  return toLocaleDigits(Number(year.format(new Date())), locale);
}
