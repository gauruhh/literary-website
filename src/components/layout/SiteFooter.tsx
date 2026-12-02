import { useLocale, useTranslations } from "next-intl";
import { siteConfig } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { Ornament } from "@/components/literary/Ornament";
import { NAV_ITEMS } from "./nav-items";

export function SiteFooter() {
  const locale = useLocale();
  const t = useTranslations("Footer");
  const nav = useTranslations("Nav");

  return (
    <footer className="mt-24 border-t border-parchment">
      <div className="mx-auto max-w-6xl px-5 pt-10 pb-14 sm:px-8">
        <Ornament className="mx-auto mb-10 text-sepia" />
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="font-display text-2xl text-ink">{siteConfig.name[locale]}</p>
            <p className="mt-3 max-w-prose text-ink-muted">{t("preview")}</p>
          </div>
          <div className="grid gap-8 sm:grid-cols-2">
            <nav aria-label={nav("footer")}>
              <ul className="space-y-1">
                {NAV_ITEMS.map((item) => (
                  <li key={item.key}>
                    <Link href={item.href} className="text-ink-muted no-underline hover:text-ink">
                      {nav(item.key)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div>
              <h2 className="smallcaps font-body text-base text-sepia-text">{t("colophon")}</h2>
              <p className="mt-1 text-sm text-ink-muted">{t("typeset")}</p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
